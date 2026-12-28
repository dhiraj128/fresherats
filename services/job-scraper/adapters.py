"""Modular direct-company ATS fetchers for all 7 supported platforms (with pagination)."""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone
from typing import Any

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from fresher_filter import is_entry_level_title, matches_india_or_remote, strip_html

REQUEST_TIMEOUT = 12
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; FresherATS-JobPipeline/2.5)",
    "Accept": "application/json",
}
MULTI_LOC_RE = re.compile(r"\b\d+\s+locations?\b|\bmultiple\s+locations?\b", re.I)


def build_http_session() -> requests.Session:
    """Create a pooled HTTP session with automatic retries on transient errors."""
    session = requests.Session()
    retry = Retry(
        total=2,
        connect=2,
        read=2,
        backoff_factor=0.5,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=("GET", "POST"),
        raise_on_status=False,
    )
    adapter = HTTPAdapter(max_retries=retry, pool_connections=16, pool_maxsize=16)
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    session.headers.update(HEADERS)
    return session


def _stable_short_hash(value: str) -> str:
    return hashlib.sha1(value.encode("utf-8")).hexdigest()[:12]


def _epoch_ms_to_iso(value: Any) -> str | None:
    if isinstance(value, (int, float)) and value > 0:
        return datetime.fromtimestamp(value / 1000, tz=timezone.utc).isoformat()
    return None


def _location_from_sr(loc: dict[str, Any]) -> str:
    parts = [
        str(loc.get("city") or "").strip(),
        str(loc.get("region") or "").strip(),
        str(loc.get("country") or "").strip(),
    ]
    label = ", ".join(p for p in parts if p)
    if loc.get("remote"):
        label = f"{label} (Remote)".strip() if label else "Remote"
    return label or "India / Remote"


def fetch_greenhouse(
    session: requests.Session,
    company_name: str,
    slug: str,
    _meta: dict[str, Any],
) -> tuple[list[dict[str, Any]], bool, str | None]:
    url = f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true"
    resp = session.get(url, timeout=REQUEST_TIMEOUT)
    if not resp.ok:
        return [], False, f"HTTP {resp.status_code}"
    data = resp.json()
    jobs = data.get("jobs", []) or []
    results: list[dict[str, Any]] = []
    for item in jobs:
        title = str(item.get("title") or "").strip()
        loc = str((item.get("location") or {}).get("name") or "").strip()
        # Capture offices array when location is ambiguous or generic
        offices = item.get("offices") or []
        if offices and isinstance(offices, list):
            office_names = [str(o.get("name") or "").strip() for o in offices[:3] if isinstance(o, dict) and o.get("name")]
            if office_names and not loc:
                loc = ", ".join(office_names)
        apply_url = str(item.get("absolute_url") or "").strip()
        jd_text = strip_html(str(item.get("content") or ""))
        posted_at = item.get("updated_at") or item.get("first_published")
        if title and apply_url:
            results.append(
                {
                    "external_id": f"gh-{slug}-{item.get('id')}",
                    "ats_type": "greenhouse",
                    "company_name": company_name,
                    "title": title,
                    "location": loc or "India / Remote",
                    "apply_url": apply_url,
                    "jd_text": jd_text,
                    "posted_at": posted_at,
                }
            )
    return results, True, None


def fetch_lever(
    session: requests.Session,
    company_name: str,
    slug: str,
    _meta: dict[str, Any],
) -> tuple[list[dict[str, Any]], bool, str | None]:
    url = f"https://api.lever.co/v0/postings/{slug}?mode=json"
    resp = session.get(url, timeout=REQUEST_TIMEOUT)
    if not resp.ok:
        return [], False, f"HTTP {resp.status_code}"
    postings = resp.json()
    if not isinstance(postings, list):
        return [], False, "unexpected JSON shape"
    results: list[dict[str, Any]] = []
    for item in postings:
        title = str(item.get("text") or "").strip()
        categories = item.get("categories") or {}
        loc = str(categories.get("location") or "").strip()
        all_locs = categories.get("allLocations") or []
        if not loc and isinstance(all_locs, list) and all_locs:
            loc = ", ".join(str(x).strip() for x in all_locs[:3] if x)
        workplace = str(item.get("workplaceType") or "").strip().lower()
        if workplace == "remote" and "remote" not in loc.lower():
            loc = f"{loc} (Remote)".strip() if loc else "Remote"
        apply_url = str(item.get("hostedUrl") or item.get("applyUrl") or "").strip()
        lists_text = " ".join(
            f"{lst.get('text', '')} {lst.get('content', '')}"
            for lst in (item.get("lists") or [])
            if isinstance(lst, dict)
        )
        jd_text = strip_html(
            " ".join(
                [
                    str(item.get("descriptionPlain") or item.get("description") or ""),
                    lists_text,
                    str(item.get("additionalPlain") or ""),
                ]
            )
        )
        if title and apply_url:
            results.append(
                {
                    "external_id": f"lv-{slug}-{item.get('id')}",
                    "ats_type": "lever",
                    "company_name": company_name,
                    "title": title,
                    "location": loc or "India / Remote",
                    "apply_url": apply_url,
                    "jd_text": jd_text,
                    "posted_at": _epoch_ms_to_iso(item.get("createdAt")),
                }
            )
    return results, True, None


def fetch_ashby(
    session: requests.Session,
    company_name: str,
    slug: str,
    _meta: dict[str, Any],
) -> tuple[list[dict[str, Any]], bool, str | None]:
    url = f"https://api.ashbyhq.com/posting-api/job-board/{slug}"
    resp = session.get(url, timeout=REQUEST_TIMEOUT)
    if not resp.ok:
        return [], False, f"HTTP {resp.status_code}"
    jobs = (resp.json() or {}).get("jobs", []) or []
    results: list[dict[str, Any]] = []
    for item in jobs:
        title = str(item.get("title") or "").strip()
        loc = str(item.get("location") or "").strip()
        sec_locs = item.get("secondaryLocations") or []
        if sec_locs and isinstance(sec_locs, list):
            extra = ", ".join(
                str(s.get("location") or "")
                for s in sec_locs[:3]
                if isinstance(s, dict) and s.get("location")
            )
            if extra:
                loc = f"{loc}; {extra}" if loc else extra
        if item.get("isRemote") and "remote" not in loc.lower():
            loc = f"{loc} (Remote)".strip() if loc else "Remote"
        apply_url = str(item.get("jobUrl") or item.get("applyUrl") or "").strip()
        jd_text = strip_html(str(item.get("descriptionHtml") or item.get("descriptionPlain") or ""))
        if title and apply_url:
            results.append(
                {
                    "external_id": f"ab-{slug}-{item.get('id')}",
                    "ats_type": "ashby",
                    "company_name": company_name,
                    "title": title,
                    "location": loc or "Remote",
                    "apply_url": apply_url,
                    "jd_text": jd_text,
                    "posted_at": item.get("publishedAt"),
                }
            )
    return results, True, None


def fetch_smartrecruiters(
    session: requests.Session,
    company_name: str,
    slug: str,
    _meta: dict[str, Any],
) -> tuple[list[dict[str, Any]], bool, str | None]:
    """Paginated SmartRecruiters fetcher prioritizing country=IN plus 1 global remote sweep."""
    seen_ids: set[str] = set()
    raw_items: list[dict[str, Any]] = []
    any_ok = False
    last_err: str | None = None

    # Pass 1: all India postings (SmartRecruiters REQUIRES lowercase country=in!)
    for offset in range(0, 600, 100):
        url = f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?country=in&limit=100&offset={offset}"
        resp = session.get(url, timeout=REQUEST_TIMEOUT)
        if not resp.ok:
            last_err = f"HTTP {resp.status_code}"
            break
        any_ok = True
        payload = resp.json() or {}
        content = payload.get("content", []) or []
        total_found = int(payload.get("totalFound") or 0)
        for item in content:
            pid = str(item.get("id") or "")
            if pid and pid not in seen_ids:
                seen_ids.add(pid)
                raw_items.append(item)
        if len(content) < 100 or offset + len(content) >= total_found:
            break

    # Pass 2: 200 latest global postings to catch Global/APAC remote fresher roles
    for offset in (0, 100):
        url = f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=100&offset={offset}"
        resp = session.get(url, timeout=REQUEST_TIMEOUT)
        if not resp.ok:
            if not any_ok:
                last_err = f"HTTP {resp.status_code}"
            break
        any_ok = True
        payload = resp.json() or {}
        content = payload.get("content", []) or []
        total_found = int(payload.get("totalFound") or 0)
        for item in content:
            pid = str(item.get("id") or "")
            if pid and pid not in seen_ids:
                seen_ids.add(pid)
                raw_items.append(item)
        if len(content) < 100 or offset + len(content) >= total_found:
            break

    if not any_ok:
        return [], False, last_err or "smartrecruiters unreachable"

    results: list[dict[str, Any]] = []
    detail_fetched = 0
    for item in raw_items:
        posting_id = str(item.get("id") or "").strip()
        title = str(item.get("name") or "").strip()
        loc_obj = item.get("location") or {}
        loc = _location_from_sr(loc_obj if isinstance(loc_obj, dict) else {})
        if not title or not posting_id:
            continue

        eligible_loc, _ = matches_india_or_remote(loc)
        if not eligible_loc:
            continue
        # Only pull full JD detail for plausible non-senior entry-level titles
        if not is_entry_level_title(title):
            continue

        jd_text = ""
        apply_url = f"https://jobs.smartrecruiters.com/{slug}/{posting_id}"
        if detail_fetched < 120:
            try:
                detail_resp = session.get(
                    f"https://api.smartrecruiters.com/v1/companies/{slug}/postings/{posting_id}",
                    timeout=REQUEST_TIMEOUT,
                )
                detail_fetched += 1
                if detail_resp.ok:
                    detail = detail_resp.json() or {}
                    apply_url = str(detail.get("postingUrl") or detail.get("applyUrl") or apply_url).strip()
                    sections = (detail.get("jobAd") or {}).get("sections") or {}
                    parts = [
                        str((sections.get(key) or {}).get("text") or "")
                        for key in ("companyDescription", "jobDescription", "qualifications", "additionalInformation")
                        if isinstance(sections.get(key), dict)
                    ]
                    jd_text = strip_html(" ".join(parts))
            except Exception:
                pass

        results.append(
            {
                "external_id": f"sr-{slug}-{posting_id}",
                "ats_type": "smartrecruiters",
                "company_name": company_name,
                "title": title,
                "location": loc,
                "apply_url": apply_url,
                "jd_text": jd_text or f"{title} at {company_name} ({loc})",
                "posted_at": item.get("releasedDate"),
            }
        )
    return results, True, None


def fetch_workable(
    session: requests.Session,
    company_name: str,
    slug: str,
    _meta: dict[str, Any],
) -> tuple[list[dict[str, Any]], bool, str | None]:
    url = f"https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true"
    resp = session.get(url, timeout=REQUEST_TIMEOUT)
    if not resp.ok:
        return [], False, f"HTTP {resp.status_code}"
    jobs = (resp.json() or {}).get("jobs", []) or []
    results: list[dict[str, Any]] = []
    for item in jobs:
        title = str(item.get("title") or "").strip()
        city = str(item.get("city") or "").strip()
        state = str(item.get("state") or "").strip()
        country = str(item.get("country") or "").strip()
        loc = ", ".join(p for p in (city, state, country) if p)
        if item.get("telecommuting") and "remote" not in loc.lower():
            loc = f"{loc} (Remote)".strip() if loc else "Remote"
        apply_url = str(item.get("url") or item.get("application_url") or "").strip()
        jd_text = strip_html(str(item.get("description") or ""))
        shortcode = item.get("shortcode") or item.get("id") or _stable_short_hash(apply_url)
        if title and apply_url:
            results.append(
                {
                    "external_id": f"wk-{slug}-{shortcode}",
                    "ats_type": "workable",
                    "company_name": company_name,
                    "title": title,
                    "location": loc or "India / Remote",
                    "apply_url": apply_url,
                    "jd_text": jd_text,
                    "posted_at": item.get("published_on") or item.get("created_at"),
                }
            )
    return results, True, None


def fetch_recruitee(
    session: requests.Session,
    company_name: str,
    slug: str,
    _meta: dict[str, Any],
) -> tuple[list[dict[str, Any]], bool, str | None]:
    url = f"https://{slug}.recruitee.com/api/offers"
    resp = session.get(url, timeout=REQUEST_TIMEOUT)
    if not resp.ok:
        return [], False, f"HTTP {resp.status_code}"
    offers = (resp.json() or {}).get("offers", []) or []
    results: list[dict[str, Any]] = []
    for item in offers:
        title = str(item.get("title") or "").strip()
        loc = str(item.get("location") or "").strip()
        country = str(item.get("country") or "").strip()
        if country and country.lower() not in loc.lower():
            loc = f"{loc}, {country}".strip(", ")
        if item.get("remote") and "remote" not in loc.lower():
            loc = f"{loc} (Remote)".strip() if loc else "Remote"
        apply_url = str(item.get("careers_apply_url") or item.get("careers_url") or "").strip()
        jd_text = strip_html(
            " ".join(
                [
                    str(item.get("description") or ""),
                    str(item.get("requirements") or ""),
                ]
            )
        )
        if title and apply_url:
            results.append(
                {
                    "external_id": f"rc-{slug}-{item.get('id')}",
                    "ats_type": "recruitee",
                    "company_name": company_name,
                    "title": title,
                    "location": loc or "India / Remote",
                    "apply_url": apply_url,
                    "jd_text": jd_text,
                    "posted_at": item.get("published_at") or item.get("created_at"),
                }
            )
    return results, True, None


def fetch_workday(
    session: requests.Session,
    company_name: str,
    slug: str,
    meta: dict[str, Any],
) -> tuple[list[dict[str, Any]], bool, str | None]:
    """Paginated Workday fetcher for India/Remote fresher roles across multiple targeted keywords.
    Verifies multi-location cards ('2 Locations') via detail JSON instead of silently dropping them.
    """
    wd_instance = str(meta.get("wd_instance") or "").strip()
    site_id = str(meta.get("site_id") or "").strip()
    if not wd_instance or not site_id:
        return [], False, "missing ats_meta wd_instance/site_id"

    base_host = f"https://{slug}.{wd_instance}.myworkdayjobs.com"
    list_url = f"{base_host}/wday/cxs/{slug}/{site_id}/jobs"
    # Targeted India/fresher sweeps across all 8 sectors
    query_plan = (
        ("India", 180),
        ("India intern", 80),
        ("India graduate", 80),
        ("India trainee", 60),
        ("India fresher", 40),
        ("India software", 60),
        ("India data", 60),
        ("India cloud", 40),
        ("India qa", 40),
        ("India product", 40),
        ("India design", 40),
        ("India analyst", 80),
        ("India associate", 80),
    )
    seen_paths: set[str] = set()
    results: list[dict[str, Any]] = []
    any_ok = False
    last_err: str | None = None
    detail_fetched = 0
    max_details = 85

    for search_text, max_offset in query_plan:
        for offset in range(0, max_offset + 1, 20):
            try:
                resp = session.post(
                    list_url,
                    json={
                        "appliedFacets": {},
                        "limit": 20,
                        "offset": offset,
                        "searchText": search_text,
                    },
                    timeout=REQUEST_TIMEOUT,
                )
                if not resp.ok:
                    last_err = f"HTTP {resp.status_code}"
                    break
                any_ok = True
                data = resp.json() or {}
                postings = data.get("jobPostings", []) or []
                total = int(data.get("total") or 0)
            except Exception as exc:
                last_err = str(exc)
                break

            for item in postings:
                ext_path = str(item.get("externalPath") or "").strip()
                title = str(item.get("title") or "").strip()
                loc = str(item.get("locationsText") or "").strip()
                if not ext_path or not title or ext_path in seen_paths:
                    continue
                seen_paths.add(ext_path)

                # Fast title filter BEFORE detail GET
                if not is_entry_level_title(title):
                    continue

                is_multi_loc = bool(MULTI_LOC_RE.search(loc)) or not loc
                eligible_loc, _ = matches_india_or_remote(loc)
                if not eligible_loc and not is_multi_loc:
                    continue

                if detail_fetched >= max_details:
                    if not eligible_loc:
                        continue
                    apply_url = f"{base_host}/en-US/{site_id}{ext_path}"
                    results.append(
                        {
                            "external_id": f"wd-{slug}-{_stable_short_hash(ext_path)}",
                            "ats_type": "workday",
                            "company_name": company_name,
                            "title": title,
                            "location": loc or "India",
                            "apply_url": apply_url,
                            "jd_text": f"{title} at {company_name} ({loc})",
                            "posted_at": None,
                        }
                    )
                    continue

                apply_url = f"{base_host}/en-US/{site_id}{ext_path}"
                jd_text = ""
                posted_at = None
                verified_loc = loc
                try:
                    detail_resp = session.get(
                        f"{base_host}/wday/cxs/{slug}/{site_id}{ext_path}",
                        timeout=REQUEST_TIMEOUT,
                    )
                    detail_fetched += 1
                    if detail_resp.ok:
                        info = (detail_resp.json() or {}).get("jobPostingInfo") or {}
                        jd_text = strip_html(str(info.get("jobDescription") or ""))
                        posted_at = info.get("startDate")
                        apply_url = str(info.get("externalUrl") or apply_url).strip()
                        primary_loc = str(info.get("location") or "").strip()
                        addl_locs = info.get("additionalLocations") or []
                        addl_strs = [str(x).strip() for x in addl_locs[:5] if x]
                        combined_locs = ", ".join(p for p in [primary_loc, *addl_strs] if p)
                        if combined_locs:
                            # Prefer showing the India location first if multi-location
                            india_only = [
                                p for p in [primary_loc, *addl_strs]
                                if p and matches_india_or_remote(p)[0]
                            ]
                            verified_loc = india_only[0] if india_only else combined_locs
                except Exception:
                    pass

                final_eligible, _ = matches_india_or_remote(verified_loc)
                if not final_eligible:
                    continue

                results.append(
                    {
                        "external_id": f"wd-{slug}-{_stable_short_hash(ext_path)}",
                        "ats_type": "workday",
                        "company_name": company_name,
                        "title": title,
                        "location": verified_loc or "India",
                        "apply_url": apply_url,
                        "jd_text": jd_text or f"{title} at {company_name} ({verified_loc})",
                        "posted_at": posted_at,
                    }
                )

            if len(postings) < 20 or (total > 0 and offset + len(postings) >= total):
                break

    if not any_ok:
        return [], False, last_err or "workday unreachable"
    return results, True, None


FETCHERS = {
    "greenhouse": fetch_greenhouse,
    "lever": fetch_lever,
    "ashby": fetch_ashby,
    "smartrecruiters": fetch_smartrecruiters,
    "workable": fetch_workable,
    "recruitee": fetch_recruitee,
    "workday": fetch_workday,
}
