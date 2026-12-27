"""Concurrent Multi-ATS Direct-Company Job Pipeline & Dead-Link Sweeper for FresherATS.

Supports all 7 ATS platforms:
greenhouse, lever, ashby, smartrecruiters, workable, recruitee, workday.

- Allows all genuine direct-ATS fresher roles (Tech & Non-Tech) cleanly categorized
- Strict anti-fake, anti-consultancy, 2+ yr trap, and unpaid/bond-scam filtering
- Concurrent fetching with ThreadPoolExecutor(max_workers=8)
- Health check skips 404/403/timeout slugs without crashing the run
- Calls Gemini verification ONLY on NEW job URLs (reuses existing DB rows)
- Reconciles missing jobs per healthy board immediately to is_active = false
- Runs concurrent HTTP HEAD/GET liveness sweep to deactivate 404/410/closed URLs
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

from adapters import FETCHERS, build_http_session
from fresher_filter import (
    CLOSED_JOB_MARKERS,
    analyze_jd_with_gemini,
    classify_role_category,
    detect_trap_deterministic,
    is_entry_level_title,
    matches_india_or_remote,
)

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent.parent
SEED_FILE = BASE_DIR / "seed_companies.json"
ALL_ATS = (
    "greenhouse",
    "lever",
    "ashby",
    "smartrecruiters",
    "workable",
    "recruitee",
    "workday",
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def load_env_files() -> None:
    """Load credentials from local env files without overriding explicit OS env vars."""
    for candidate in (
        REPO_ROOT / "apps" / "web" / ".env.local",
        REPO_ROOT / ".env.local",
        BASE_DIR / ".env",
    ):
        if candidate.exists():
            load_dotenv(dotenv_path=candidate, override=False)


def load_companies() -> list[dict[str, Any]]:
    if not SEED_FILE.exists():
        return []
    with SEED_FILE.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return data if isinstance(data, list) else []


def create_supabase_client() -> Any | None:
    url = (os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").strip()
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if (
        not url
        or not key
        or "your-project.supabase.co" in url
        or key == "your-service-role-key"
    ):
        return None
    from supabase import create_client

    return create_client(url, key)


def _fetch_one(source: dict[str, Any]) -> dict[str, Any]:
    name = str(source.get("company_name") or "").strip()
    ats_type = str(source.get("ats_type") or "").strip().lower()
    slug = str(source.get("board_slug") or "").strip()
    meta = source.get("ats_meta") if isinstance(source.get("ats_meta"), dict) else {}

    fetcher = FETCHERS.get(ats_type)
    if not fetcher or not name or not slug:
        return {
            "source": source,
            "ats_type": ats_type,
            "company_name": name,
            "healthy": False,
            "raw_jobs": [],
            "error": "invalid source definition",
        }

    session = build_http_session()
    try:
        raw_jobs, healthy, err = fetcher(session, name, slug, meta)
        return {
            "source": source,
            "ats_type": ats_type,
            "company_name": name,
            "healthy": healthy,
            "raw_jobs": raw_jobs,
            "error": err,
        }
    except Exception as exc:
        return {
            "source": source,
            "ats_type": ats_type,
            "company_name": name,
            "healthy": False,
            "raw_jobs": [],
            "error": type(exc).__name__,
        }
    finally:
        session.close()


def _check_url_alive(row: dict[str, Any]) -> tuple[str, str, bool, str]:
    """Return (job_id, ats_type, is_dead, reason). Never falsely marks bot-protected 403/429/timeouts dead."""
    url = str(row.get("apply_url") or "").strip()
    job_id = str(row.get("id") or "")
    ats = str(row.get("ats_type") or "")
    if not url or not url.startswith("http"):
        return job_id, ats, True, "invalid_url"

    session = build_http_session()
    try:
        resp = session.head(url, allow_redirects=True, timeout=6)
        if resp.status_code in (404, 410):
            return job_id, ats, True, f"HEAD_{resp.status_code}"
        if resp.status_code in (403, 405) or resp.status_code >= 500:
            # Retry once with lightweight GET (only reads up to 16 KB to detect closed markers)
            resp_g = session.get(url, allow_redirects=True, timeout=7, stream=True)
            try:
                if resp_g.status_code in (404, 410):
                    return job_id, ats, True, f"GET_{resp_g.status_code}"
                if resp_g.status_code == 200:
                    chunk = b""
                    for part in resp_g.iter_content(chunk_size=4096):
                        chunk += part
                        if len(chunk) >= 20000:
                            break
                    text_l = chunk.decode("utf-8", errors="ignore").lower()
                    for marker in CLOSED_JOB_MARKERS:
                        if marker in text_l:
                            return job_id, ats, True, f"marker:{marker[:24]}"
            finally:
                resp_g.close()
        return job_id, ats, False, "ok"
    except Exception:
        return job_id, ats, False, "network_skip"
    finally:
        session.close()


def sweep_dead_links(supabase: Any, max_checks: int = 220) -> dict[str, int]:
    """Run concurrent HTTP HEAD/GET liveness check on active job URLs."""
    resp = (
        supabase.table("jobs")
        .select("id, ats_type, apply_url")
        .eq("is_active", True)
        .limit(max_checks)
        .execute()
    )
    rows = resp.data or []
    dead_by_ats: dict[str, list[str]] = defaultdict(list)

    with ThreadPoolExecutor(max_workers=10) as pool:
        futures = [pool.submit(_check_url_alive, row) for row in rows]
        for fut in as_completed(futures):
            job_id, ats, is_dead, reason = fut.result()
            if is_dead and job_id:
                dead_by_ats[ats].append(job_id)
                print(f"  [sweep-dead] {ats} {job_id}: {reason}")

    counts: dict[str, int] = {}
    for ats, ids in dead_by_ats.items():
        for idx in range(0, len(ids), 100):
            supabase.table("jobs").update({"is_active": False}).in_(
                "id", ids[idx : idx + 100]
            ).execute()
        counts[ats] = len(ids)
    return counts


def fetch_existing_jobs_index(supabase: Any) -> dict[str, dict[str, Any]]:
    """Fetch minimal columns for all active/inactive jobs to skip duplicate Gemini calls."""
    existing: dict[str, dict[str, Any]] = {}
    page_size = 1000
    offset = 0
    while True:
        resp = (
            supabase.table("jobs")
            .select(
                "id, apply_url, ats_type, company_name, role_category, extracted_skills, is_true_fresher, trap_reason, is_active"
            )
            .range(offset, offset + page_size - 1)
            .execute()
        )
        rows = resp.data or []
        for row in rows:
            url = row.get("apply_url")
            if url:
                existing[url] = row
        if len(rows) < page_size:
            break
        offset += page_size
    return existing


def sync(
    dry_run: bool = False,
    limit_companies: int | None = None,
    max_gemini_calls: int = 100,
    skip_sweep: bool = False,
) -> int:
    load_env_files()
    companies = load_companies()
    if limit_companies is not None:
        companies = companies[:limit_companies]

    supabase = None if dry_run else create_supabase_client()
    if not dry_run and supabase is None:
        print("[FresherATS] Missing live Supabase env vars; running in dry-run mode.")
        dry_run = True

    existing_by_url: dict[str, dict[str, Any]] = {}
    if supabase is not None:
        try:
            existing_by_url = fetch_existing_jobs_index(supabase)
            print(f"[FresherATS] Loaded {len(existing_by_url)} existing job URLs from Supabase.")
        except Exception as exc:
            print(f"[warn] Could not read existing jobs index: {exc}")

    stats: dict[str, dict[str, int]] = {
        ats: {
            "checked": 0,
            "healthy": 0,
            "raw_roles": 0,
            "eligible": 0,
            "new_gemini": 0,
            "traps": 0,
            "upserted": 0,
            "deactivated": 0,
            "dead_swept": 0,
        }
        for ats in ALL_ATS
    }

    healthy_boards: set[tuple[str, str]] = set()
    seen_urls: set[str] = set()
    candidates: list[dict[str, Any]] = []
    gemini_used = 0
    now_iso = _now_iso()

    print(f"[FresherATS] Scanning {len(companies)} companies across 7 ATS platforms (8 workers)...")

    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(_fetch_one, src) for src in companies]
        for fut in as_completed(futures):
            res = fut.result()
            ats = res["ats_type"]
            if ats not in stats:
                continue
            stats[ats]["checked"] += 1
            if not res["healthy"]:
                continue

            stats[ats]["healthy"] += 1
            healthy_boards.add((res["company_name"], ats))
            raw_jobs = res["raw_jobs"]
            stats[ats]["raw_roles"] += len(raw_jobs)

            for job in raw_jobs:
                eligible_loc, is_remote = matches_india_or_remote(job["location"])
                if not eligible_loc:
                    continue
                if not is_entry_level_title(job["title"], job.get("jd_text") or ""):
                    continue
                apply_url = job["apply_url"]
                if not apply_url or apply_url in seen_urls:
                    continue
                seen_urls.add(apply_url)
                stats[ats]["eligible"] += 1

                # Always run clean deterministic recategorization so non-tech never stays "Software Engineering"
                clean_category = classify_role_category(job["title"], job.get("jd_text") or "")

                prior = existing_by_url.get(apply_url)
                if prior:
                    skills = prior.get("extracted_skills") or []
                    category = clean_category
                    is_true_fresher = bool(prior.get("is_true_fresher", True))
                    trap_reason = prior.get("trap_reason")
                else:
                    if gemini_used < max_gemini_calls:
                        analysis = analyze_jd_with_gemini(job["title"], job["jd_text"])
                        if analysis.get("used_ai"):
                            gemini_used += 1
                            stats[ats]["new_gemini"] += 1
                    else:
                        analysis = detect_trap_deterministic(job["title"], job["jd_text"])

                    skills = analysis["extracted_skills"][:5]
                    category = analysis["role_category"] or clean_category
                    is_true_fresher = bool(analysis["is_true_fresher"])
                    trap_reason = analysis["trap_reason"]

                if not is_true_fresher:
                    stats[ats]["traps"] += 1

                candidates.append(
                    {
                        "external_id": job["external_id"],
                        "ats_type": ats,
                        "company_name": job["company_name"],
                        "title": job["title"][:240],
                        "role_category": category,
                        "location": job["location"][:180],
                        "is_remote": is_remote,
                        "apply_url": apply_url,
                        "jd_text": (job["jd_text"] or "")[:18000],
                        "extracted_skills": skills,
                        "is_true_fresher": is_true_fresher,
                        "trap_reason": trap_reason,
                        "is_active": True,
                        "posted_at": job["posted_at"] or now_iso,
                        "last_seen_at": now_iso,
                    }
                )

    if not dry_run and supabase is not None:
        try:
            source_rows = [
                {
                    "company_name": s["company_name"],
                    "ats_type": s["ats_type"],
                    "board_slug": s["board_slug"],
                    "ats_meta": s.get("ats_meta") or {},
                    "is_enabled": (s["company_name"], s["ats_type"]) in healthy_boards,
                }
                for s in companies
                if s.get("ats_type") in ALL_ATS
            ]
            for idx in range(0, len(source_rows), 100):
                supabase.table("company_sources").upsert(
                    source_rows[idx : idx + 100],
                    on_conflict="ats_type,board_slug",
                ).execute()
        except Exception as exc:
            print(f"[warn] company_sources sync skipped: {exc}")

        for idx in range(0, len(candidates), 50):
            batch = candidates[idx : idx + 50]
            try:
                supabase.table("jobs").upsert(batch, on_conflict="apply_url").execute()
                for row in batch:
                    stats[row["ats_type"]]["upserted"] += 1
            except Exception as exc:
                print(f"[error] jobs batch upsert failed ({idx}): {exc}")

        # Reconcile healthy boards: immediately deactivate jobs no longer in live ATS feed
        stale_by_ats: dict[str, list[str]] = defaultdict(list)
        for url, row in existing_by_url.items():
            if not row.get("is_active"):
                continue
            board_key = (row.get("company_name"), row.get("ats_type"))
            if board_key in healthy_boards and url not in seen_urls:
                stale_by_ats[row["ats_type"]].append(row["id"])

        for ats, ids in stale_by_ats.items():
            for idx in range(0, len(ids), 100):
                batch_ids = ids[idx : idx + 100]
                supabase.table("jobs").update({"is_active": False}).in_("id", batch_ids).execute()
                stats[ats]["deactivated"] += len(batch_ids)

        # Automated Dead-Link & Closed-Job HTTP Sweeper
        if not skip_sweep:
            print("[FresherATS] Running HTTP HEAD/GET dead-link sweeper on active apply_urls...")
            swept = sweep_dead_links(supabase)
            for ats, cnt in swept.items():
                if ats in stats:
                    stats[ats]["dead_swept"] += cnt

    print("\n=== FRESHERATS MULTI-ATS SYNC SUMMARY ===")
    header = (
        f"{'ATS':<16} {'Checked':>7} {'Healthy':>7} {'Raw':>7} {'Eligible':>8} "
        f"{'Gemini':>6} {'Traps':>5} {'Upserted':>8} {'Closed':>6} {'Swept':>5}"
    )
    print(header)
    print("-" * len(header))
    totals = {k: 0 for k in stats["greenhouse"]}
    for ats in ALL_ATS:
        s = stats[ats]
        for k in totals:
            totals[k] += s[k]
        print(
            f"{ats:<16} {s['checked']:>7} {s['healthy']:>7} {s['raw_roles']:>7} "
            f"{s['eligible']:>8} {s['new_gemini']:>6} {s['traps']:>5} "
            f"{s['upserted']:>8} {s['deactivated']:>6} {s['dead_swept']:>5}"
        )
    print("-" * len(header))
    print(
        f"{'TOTAL':<16} {totals['checked']:>7} {totals['healthy']:>7} {totals['raw_roles']:>7} "
        f"{totals['eligible']:>8} {totals['new_gemini']:>6} {totals['traps']:>5} "
        f"{totals['upserted']:>8} {totals['deactivated']:>6} {totals['dead_swept']:>5}"
    )
    print(f"Dry run: {dry_run} | Gemini calls used: {gemini_used}/{max_gemini_calls}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="FresherATS 7-ATS Job Sync Pipeline")
    parser.add_argument("--dry-run", action="store_true", help="Do not write to Supabase")
    parser.add_argument("--limit-companies", type=int, default=None, help="Cap companies checked")
    parser.add_argument("--max-gemini-calls", type=int, default=100, help="Cap Gemini API verifications per run")
    parser.add_argument("--skip-sweep", action="store_true", help="Skip HTTP dead-link sweeper")
    args = parser.parse_args()
    return sync(
        dry_run=args.dry_run,
        limit_companies=args.limit_companies,
        max_gemini_calls=args.max_gemini_calls,
        skip_sweep=args.skip_sweep,
    )


if __name__ == "__main__":
    sys.exit(main())
