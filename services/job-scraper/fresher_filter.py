"""All-category India/Remote fresher filter, trap/scam detector, dead-link markers, and Gemini verifier."""

from __future__ import annotations

import json
import os
import re
from html import unescape
from typing import Any

INDIA_LOCATION_KEYWORDS = (
    "india",
    "bengaluru",
    "bangalore",
    "hyderabad",
    "pune",
    "chennai",
    "mumbai",
    "gurgaon",
    "gurugram",
    "noida",
    "delhi",
    "ncr",
    "kolkata",
    "ahmedabad",
    "kochi",
    "cochin",
    "jaipur",
    "chandigarh",
    "indore",
    "coimbatore",
    "trivandrum",
    "thiruvananthapuram",
    "visakhapatnam",
    "bhubaneswar",
)

REMOTE_KEYWORDS = (
    "remote",
    "work from home",
    "wfh",
    "distributed",
    "anywhere",
)

NON_INDIA_REMOTE_EXCLUSIONS = (
    "us only",
    "u.s. only",
    "usa only",
    "united states only",
    "north america only",
    "canada only",
    "eu only",
    "europe only",
    "emea only",
    "uk only",
    "united kingdom only",
    "latam only",
    "australia only",
    "germany only",
    "france only",
    "brazil only",
    "poland only",
    "mexico only",
    "remote - us",
    "remote, us",
    "remote (us)",
    "remote - uk",
    "remote - eu",
    "remote - emea",
    "remote - latam",
    "remote - canada",
)

# Entry-level / intern / graduate / 0-1 yr title patterns (both Tech and Non-Tech)
ENTRY_LEVEL_PATTERNS = (
    r"\bintern\b",
    r"\binternship\b",
    r"\bco[\s\-]?op\b",
    r"\bfresher\b",
    r"\bgraduate\b",
    r"\bnew\s+grad",
    r"\buniversity\s+grad",
    r"\bcampus\b",
    r"\btrainee\b",
    r"\bapprentice\b",
    r"\bjunior\b",
    r"\bassociate\b",
    r"\bsde[\s\-]?1\b",
    r"\bsde[\s\-]?i\b",
    r"\bswe[\s\-]?1\b",
    r"\bswe[\s\-]?i\b",
    r"\bsoftware\s+engineer\s+i\b",
    r"\bsoftware\s+developer\s+i\b",
    r"\bentry[\s\-]?level\b",
    r"\b0[\s\-]?[\-–to]+\s*1\s*(?:yr|year)",
    r"\b2025\b",
    r"\b2026\b",
    r"\b2027\b",
    r"\banalyst\b",
)

SENIOR_EXCLUSIONS = (
    r"\bsenior\b",
    r"\bsr\.?\b",
    r"\bstaff\b",
    r"\bprincipal\b",
    r"\blead\b",
    r"\bmanager\b",
    r"\bdirector\b",
    r"\bhead\s+of\b",
    r"\bvp\b",
    r"\bvice\s+president\b",
    r"\barchitect\b",
    r"\bsde[\s\-]?2\b",
    r"\bsde[\s\-]?3\b",
    r"\bsde[\s\-]?ii\b",
    r"\bsde[\s\-]?iii\b",
    r"\bswe[\s\-]?2\b",
    r"\bswe[\s\-]?3\b",
    r"\bsoftware\s+engineer\s+ii\b",
    r"\bsoftware\s+engineer\s+iii\b",
    r"\bdistinguished\b",
    r"\bfellow\b",
    r"\bexpert\b",
)

# Anti-consultancy / fake spam title guard (legitimate non-tech roles remain allowed)
CONSULTANCY_SPAM_EXCLUSIONS = (
    r"pay[\s\-]?to[\s\-]?(?:train|work|apply)",
    r"registration\s+fee",
    r"security\s+deposit",
    r"commission[\s\-]?only",
    r"staffing\s+agency",
    r"\bunpaid\s+intern(?:ship)?\b",
)

TRAP_YEAR_PATTERNS = [
    re.compile(
        r"(?:minimum|at\s+least|requires?|must\s+have)\s+([2-9]|1[0-5])\s*(?:\+|to|\-|–)?\s*\d*\s*(?:years?|yrs?)",
        re.I,
    ),
    re.compile(
        r"\b([2-9]|1[0-5])\s*\+\s*(?:years?|yrs?)(?:\s+of)?(?:\s+[a-z\-]+){0,3}\s+experience",
        re.I,
    ),
    re.compile(
        r"\b([2-9])\s*(?:\-|–|to)\s*\d+\s*(?:years?|yrs?)\s+(?:of\s+)?(?:[a-z\-]+\s+){0,2}experience",
        re.I,
    ),
]

SCAM_BOND_PATTERNS = [
    re.compile(r"pay[\s\-]?to[\s\-]?(?:train|work|apply)|registration\s+fee|security\s+deposit", re.I),
    re.compile(r"(?:service\s+agreement|employment\s+bond|training\s+bond)\s+of\s+(?:[2-9]\s+years?|rs\.?|inr)", re.I),
    re.compile(r"unpaid\s+internship", re.I),
    re.compile(r"commission[\s\-]?only\s+(?:role|job|position|pay)", re.I),
]

CLOSED_JOB_MARKERS = (
    "this job is no longer available",
    "job is no longer open",
    "no longer accepting applications",
    "this position has been filled",
    "position has been closed",
    "job posting has expired",
    "job posting has closed",
    "we couldn't find that page",
    "page not found",
    "the job you are looking for is no longer",
)

SKILL_DICTIONARY: list[tuple[str, list[str]]] = [
    ("TypeScript", ["typescript"]),
    ("JavaScript", ["javascript", "es6"]),
    ("Python", ["python"]),
    ("Java", ["java"]),
    ("C++", ["c++", "cpp"]),
    ("C#", ["c#", ".net"]),
    ("Go", ["golang"]),
    ("Rust", ["rust"]),
    ("SQL", ["sql"]),
    ("React", ["react", "reactjs", "react.js"]),
    ("Next.js", ["next.js", "nextjs"]),
    ("Node.js", ["node.js", "nodejs"]),
    ("FastAPI", ["fastapi"]),
    ("Django", ["django"]),
    ("Spring Boot", ["spring boot", "springboot"]),
    ("PostgreSQL", ["postgresql", "postgres"]),
    ("MySQL", ["mysql"]),
    ("MongoDB", ["mongodb"]),
    ("Redis", ["redis"]),
    ("Kafka", ["kafka"]),
    ("Docker", ["docker"]),
    ("Kubernetes", ["kubernetes", "k8s"]),
    ("AWS", ["aws", "amazon web services"]),
    ("GCP", ["gcp", "google cloud"]),
    ("Azure", ["azure"]),
    ("CI/CD", ["ci/cd", "github actions", "jenkins"]),
    ("Linux", ["linux"]),
    ("Git", ["git", "github"]),
    ("Power BI", ["power bi", "powerbi"]),
    ("Tableau", ["tableau"]),
    ("Pandas", ["pandas"]),
    ("PyTorch", ["pytorch"]),
    ("TensorFlow", ["tensorflow"]),
    ("LLM", ["llm", "generative ai", "genai"]),
    ("RAG", ["rag", "retrieval augmented"]),
    ("Excel", ["excel", "google sheets"]),
    ("CRM / Salesforce", ["salesforce", "hubspot", "crm"]),
    ("SEO", ["seo", "sem", "google analytics"]),
    ("Figma", ["figma"]),
    ("Accounting / Tally", ["tally", "gaap", "ifrs", "accounting", "reconciliation"]),
    ("Recruiting / ATS", ["sourcing", "recruiting", "talent acquisition"]),
    ("Communication", ["stakeholder management", "communication", "negotiation"]),
]

VALID_CATEGORIES = {
    "Software Engineering",
    "Data & Analytics",
    "AI & ML",
    "Product & Design",
    "DevOps & Cloud",
    "Sales & Business",
    "Marketing & Growth",
    "Finance & Legal",
    "HR & Operations",
    "General Fresher",
}


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = unescape(raw)
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", text, flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def matches_india_or_remote(location: str) -> tuple[bool, bool]:
    """Return (is_eligible, is_remote) for strict India cities or Global/India Remote."""
    loc = (location or "").lower()
    is_remote = any(kw in loc for kw in REMOTE_KEYWORDS)
    india_pattern = r"\b(" + "|".join(re.escape(k) for k in INDIA_LOCATION_KEYWORDS) + r")\b"
    is_india = bool(re.search(india_pattern, loc))
    if is_india:
        return True, is_remote
    if is_remote:
        if any(phrase in loc for phrase in NON_INDIA_REMOTE_EXCLUSIONS):
            return False, True
        if re.search(
            r"(,\s*(us|uk|ca|de|fr|it|es|nl|pl|se|swe|au|br|mx|sg|jp|ie)\b|\bamer\b|\bemea\b|\blatam\b|\bapac\b)",
            loc,
        ):
            if not re.search(r"\bapac\b", loc):
                return False, True
        non_india_countries = (
            "united states", "usa", "canada", "germany", "france", "spain", "italy",
            "netherlands", "brazil", "mexico", "argentina", "poland", "ireland",
            "sweden", "norway", "denmark", "japan", "singapore", "australia",
            "united kingdom", "israel", "portugal", "romania", "colombia", "philippines",
            "san francisco", "new york", "seattle", "austin", "boston", "chicago",
            "los angeles", "mountain view", "palo alto", "sunnyvale", "london",
            "berlin", "paris", "dublin", "amsterdam", "toronto", "vancouver",
            "tokyo", "sydney", "zurich", "stockholm", "california", "texas",
            "indiana", "indianapolis", "milan", "munich", "madrid", "atlanta",
        )
        if any(country in loc for country in non_india_countries) and not any(
            g in loc for g in ("global", "worldwide", "anywhere")
        ):
            return False, True
        return True, True
    return False, False


def is_entry_level_title(title: str, jd_text: str = "") -> bool:
    """Allow all legitimate entry-level fresher roles (Tech & Non-Tech); block senior & consultancy spam."""
    t = (title or "").lower()
    if any(re.search(pat, t) for pat in SENIOR_EXCLUSIONS):
        return False
    if any(re.search(pat, t) for pat in CONSULTANCY_SPAM_EXCLUSIONS):
        return False
    return any(re.search(pat, t) for pat in ENTRY_LEVEL_PATTERNS)


def classify_role_category(title: str, jd_text: str = "") -> str:
    """Categorize every fresher role cleanly across 9 domains + General Fresher.
    NEVER blindly defaults non-tech roles into Software Engineering.
    """
    title_l = (title or "").lower()

    # Check Finance & Legal, HR & Operations, Sales, Marketing BEFORE broad keywords so
    # e.g. "CA Industrial Trainee" or "Corporate Accounting Analyst" never hits Software/Data.
    if re.search(
        r"(chartered\s+accountant|\bca\b|\blegal\b|\bcounsel\b|\battorney\b|\bparalegal\b|\btax\b|\baudit\b|\baccounting\b|\baccountant\b|\bfinance\b|\bfinancial\b|accounts\s+payable|controllership|investment\s+banking|wealth\s+management|\bcompliance\b|\bgrc\b|\binsurance\b|\brisk\s+regulations?\b|private\s+financing|cash\s+management)",
        title_l,
    ):
        return "Finance & Legal"

    if re.search(
        r"(talent\s+acquisition|\brecruiter\b|\brecruiting\b|human\s+resources|\bhr\b|people\s+partner|people\s+operations|people\s+support|people\s+experience|customer\s+support|customer\s+service|technical\s+support|\bcst\b|tele[\s\-]?caller|supply\s+chain|\blogistics\b|\bprocurement\b|\bpayroll\b|resolutions\s+associate|product\s+support|operations\s+associate|service\s+operation|fraud\s+operations|credit\s+risk\s+operations|deal\s+operations|monetization\s+operations|public\s+sector\s+delivery|office\s+coordinator|admin\b)",
        title_l,
    ):
        return "HR & Operations"

    if re.search(
        r"(\bsales\b|business\s+development|\bbdr\b|\bsdr\b|account\s+executive|account\s+associate|partnerships|customer\s+success|revenue|business\s+growth|\bsmb\b)",
        title_l,
    ):
        return "Sales & Business"

    if re.search(
        r"(\bmarketing\b|\bbrand\b|\bcopywriter\b|content\s+writer|social\s+media|\bseo\b|\bsem\b|user\s+growth|field\s+marketing|demand\s+gen|communications|\bpr\b)",
        title_l,
    ):
        return "Marketing & Growth"

    if re.search(
        r"(machine\s+learning|\bml\b|\bai\b|\bgenai\b|\bllm\b|\bnlp\b|deep\s+learning|computer\s+vision|data\s+scien)",
        title_l,
    ):
        return "AI & ML"

    if re.search(
        r"(data\s+analyst|data\s+engineer|analytics|business\s+intelligence|\bbi\b|business\s+analyst|system\s+analyst|workday\s+analyst|sql\s+analyst|risk\s+analyst|quantitative)",
        title_l,
    ):
        return "Data & Analytics"

    if re.search(
        r"(devops|\bsre\b|\bcloud\b|infrastructure|platform\s+engineer|kubernetes|cyber\s*security|security\s+engineer)",
        title_l,
    ):
        return "DevOps & Cloud"

    if re.search(
        r"(product\s+manage|product\s+design|ui\s*/\s*ux|\bux\b|ui\s+design|graphic\s+design|\bdesigner\b)",
        title_l,
    ):
        return "Product & Design"

    if re.search(
        r"(\bsoftware\b|frontend|front[\s\-]?end|backend|back[\s\-]?end|full[\s\-]?stack|\bdeveloper\b|\bprogrammer\b|\bsde\b|\bswe\b|\bmobile\b|\bandroid\b|\bios\b|\bqa\b|\bsdet\b|\btest(?:ing|er)?\b|\bautomation\b|systems\s+engineer|database\s+engineer|search\s+.*engineer|research\s+.*intern|web\s+engineer|engineer)",
        title_l,
    ):
        return "Software Engineering"

    # Secondary gentle check on JD opening ONLY for generic titles like "College Intern"
    jd_l = (jd_text or "")[:400].lower()
    if any(k in jd_l for k in ("human resources", "recruitment", "operations", "customer support")):
        return "HR & Operations"
    if any(k in jd_l for k in ("sales pipeline", "cold calling", "outbound", "lead generation")):
        return "Sales & Business"
    if any(k in jd_l for k in ("marketing campaign", "social media", "seo", "content creation")):
        return "Marketing & Growth"
    if any(k in jd_l for k in ("accounting", "balance sheet", "taxation", "legal contract")):
        return "Finance & Legal"
    if any(k in jd_l for k in ("python", "java", "typescript", "javascript", "c++", "software development")):
        return "Software Engineering"

    return "General Fresher"


def extract_skills_deterministic(jd_text: str) -> list[str]:
    lower = (jd_text or "").lower()
    found: list[str] = []
    for canonical, aliases in SKILL_DICTIONARY:
        for alias in aliases:
            if any(ch in alias for ch in "+./"):
                if alias in lower:
                    found.append(canonical)
                    break
            elif re.search(rf"\b{re.escape(alias)}\b", lower):
                found.append(canonical)
                break
    return found[:5]


def detect_trap_deterministic(title: str, jd_text: str) -> dict[str, Any]:
    skills = extract_skills_deterministic(jd_text)
    category = classify_role_category(title, jd_text)

    for pattern in SCAM_BOND_PATTERNS:
        m = pattern.search(jd_text or "")
        if m:
            return {
                "extracted_skills": skills,
                "role_category": category,
                "is_true_fresher": False,
                "trap_reason": f'Flagged potential bond/pay-to-train/unpaid clause: "{m.group(0).strip()}".',
                "used_ai": False,
            }

    for pattern in TRAP_YEAR_PATTERNS:
        m = pattern.search(jd_text or "")
        if m:
            years = int(m.group(1))
            if years >= 2:
                return {
                    "extracted_skills": skills,
                    "role_category": category,
                    "is_true_fresher": False,
                    "trap_reason": f'JD mentions "{m.group(0).strip()}" despite an entry-level title.',
                    "used_ai": False,
                }

    return {
        "extracted_skills": skills,
        "role_category": category,
        "is_true_fresher": True,
        "trap_reason": None,
        "used_ai": False,
    }


def analyze_jd_with_gemini(title: str, jd_text: str) -> dict[str, Any]:
    """
    Call Gemini Flash ONLY for newly discovered jobs to:
    - extract top 5 skills (tech or domain-relevant)
    - classify role_category across all 10 clean FresherATS categories
    - set is_true_fresher (false if 2+ yrs exp, pay-to-train, unpaid, bond, or consultancy scam)
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your-gemini-api-key":
        return detect_trap_deterministic(title, jd_text)

    valid_list = json.dumps(sorted(VALID_CATEGORIES))
    prompt = (
        "Verify this entry-level job posting (Tech or Non-Tech) for Indian college freshers. "
        "Return ONLY valid JSON with exact keys:\n"
        '{"extracted_skills": string[] (top 5 concise skills relevant to this role), '
        f'"role_category": one of {valid_list}, '
        '"is_true_fresher": boolean (false if JD requires 2+ years experience OR mentions pay-to-train fees, security deposits, unpaid internships, multi-year bonds, commission-only, or consultancy scams), '
        '"trap_reason": string | null (concise reason if is_true_fresher is false)}.\n\n'
        f"TITLE: {title}\nJD:\n{jd_text[:5500]}"
    )

    try:
        import requests

        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
            },
        }
        resp = None
        for model in ("gemini-3.1-flash-lite", "gemini-3-flash-preview"):
            endpoint = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"{model}:generateContent?key={api_key}"
            )
            candidate_resp = requests.post(endpoint, json=payload, timeout=18)
            if candidate_resp.ok:
                resp = candidate_resp
                break
        if resp is not None and resp.ok:
            data = resp.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.I)
            parsed = json.loads(cleaned)
            raw_cat = str(parsed.get("role_category") or "").strip()
            fallback_cat = classify_role_category(title, jd_text)
            category = raw_cat if raw_cat in VALID_CATEGORIES else fallback_cat
            raw_skills = [str(s).strip() for s in (parsed.get("extracted_skills") or []) if str(s).strip()]
            return {
                "extracted_skills": raw_skills[:5] or extract_skills_deterministic(jd_text),
                "role_category": category,
                "is_true_fresher": bool(parsed.get("is_true_fresher", True)),
                "trap_reason": parsed.get("trap_reason") or None,
                "used_ai": True,
            }
    except Exception:
        pass

    return detect_trap_deterministic(title, jd_text)
