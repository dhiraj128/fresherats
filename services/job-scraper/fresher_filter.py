"""All-category India/Remote fresher filter, aggregator blocker, canonical URL dedupe, trap/scam detector, and Gemini verifier."""

from __future__ import annotations

import hashlib
import json
import os
import re
from html import unescape
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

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
    "vizag",
    "bhubaneswar",
    "nagpur",
    "mysuru",
    "mysore",
    "vadodara",
    "surat",
    "mohali",
    "lucknow",
    "thiruvananthapuram",
    "mangalore",
    "mangaluru",
    "nashik",
    "navi mumbai",
    "thane",
    "faridabad",
    "ghaziabad",
    "guwahati",
    "bhopal",
    "maharashtra",
    "karnataka",
    "telangana",
    "tamil nadu",
    "haryana",
    "uttar pradesh",
    "west bengal",
    "kerala",
    "gujarat",
    "rajasthan",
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
    "remote - amer",
    "americas only",
    "us/canada",
)

# Strict blocklist of third-party aggregators, middlemen, and paywalled job boards
BLOCKED_AGGREGATOR_DOMAINS = (
    "kitjob.in",
    "surelyremote.com",
    "naukri.com",
    "naukrigulf.com",
    "indeed.com",
    "indeed.co.in",
    "internshala.com",
    "linkedin.com",
    "glassdoor.com",
    "glassdoor.co.in",
    "foundit.in",
    "monsterindia.com",
    "monster.com",
    "shine.com",
    "apna.co",
    "wellfound.com",
    "angel.co",
    "cutshort.io",
    "instahyre.com",
    "unstop.com",
    "ziprecruiter.com",
    "simplyhired.com",
    "simplyhired.co.in",
    "jooble.org",
    "talent.com",
    "adzuna.in",
    "adzuna.com",
    "ambitionbox.com",
    "freshersworld.com",
    "timesjobs.com",
    "hirist.tech",
    "iimjobs.com",
    "workindia.in",
    "weekday.works",
    "jobhai.com",
    "quikr.com",
    "olx.in",
    "hirect.in",
    "internships.com",
    "wayup.com",
    "flexjobs.com",
    "remoteok.com",
    "weworkremotely.com",
    "remotive.com",
    "himalayas.app",
    "jobstreet.com",
    "seek.com.au",
    "careerbuilder.com",
)

TRACKING_QUERY_PARAMS = {
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "gh_src",
    "lever-source",
    "lever-origin",
    "ref",
    "referrer",
    "source",
    "src",
    "from",
    "trk",
    "fbclid",
    "gclid",
    "mc_cid",
    "mc_eid",
    "s",
    "ii",
}

# Entry-level / intern / graduate / 0-1 yr title patterns across all 8 sectors
ENTRY_LEVEL_PATTERNS = (
    r"\bintern\b",
    r"\binternship\b",
    r"\bco[\s\-]?op\b",
    r"\bfresher\b",
    r"\bgraduate\b",
    r"\bnew\s+grad",
    r"\buniversity\s+grad",
    r"\buniversity\s+hire",
    r"\bcampus\b",
    r"\bearly\s+career",
    r"\btrainee\b",
    r"\bapprentice\b",
    r"\bfellowship\b",
    r"\bjunior\b",
    r"\bassociate\b",
    r"\bsde[\s\-]?1\b",
    r"\bsde[\s\-]?i\b",
    r"\bswe[\s\-]?1\b",
    r"\bswe[\s\-]?i\b",
    r"\bsoftware\s+(?:development\s+)?engineer\s+(?:i|1)\b",
    r"\bsoftware\s+developer\s+(?:i|1)\b",
    r"\b(?:engineer|developer|analyst|scientist|consultant|specialist|designer|technician)\s+(?:i|1)\b",
    r"\bentry[\s\-]?level\b",
    r"\b0[\s\-–to]+1\s*(?:yr|yrs|year|years)\b",
    r"\b2025\b",
    r"\b2026\b",
    r"\b2027\b",
    r"\bsummer\s+analyst\b",
    r"\bindustrial\s+trainee\b",
    r"\bca\s+trainee\b",
    r"\barticleship\b",
    r"\bg\.e\.t\.?\b",
    r"\bgraduate\s+engineer\s+trainee\b",
    r"\bdiploma\s+engineer\s+trainee\b",
    r"\bmanagement\s+trainee\b",
    r"\bsdr\b",
    r"\bbdr\b",
    r"\bsales\s+development\s+rep",
    r"\bbusiness\s+development\s+rep",
    r"\bcustomer\s+support\s+(?:representative|agent|associate|specialist)\b",
    r"\boperations\s+executive\b",
    r"\bfinance\s+executive\b",
    r"\bmarketing\s+executive\b",
    r"\bhr\s+executive\b",
    r"\baccount\s+analyst\b",
    r"\banalyst\b",
)

# Explicit JD phrases that signal 0-1 yr fresher eligibility for clean non-senior titles
JD_FRESHER_SIGNAL_PATTERNS = (
    re.compile(r"\b0\s*(?:\-|–|to)\s*1\s*(?:years?|yrs?)\b", re.I),
    re.compile(r"\bfresh(?:er|\s+grad(?:uate)?s?)\b", re.I),
    re.compile(r"\bno\s+prior\s+(?:full[\s\-]?time\s+)?experience\b", re.I),
    re.compile(r"\b(?:2025|2026|2027)\s*(?:batch|pass[\s\-]?out|graduates?|class\s+of)\b", re.I),
    re.compile(r"\bclass\s+of\s+(?:2025|2026|2027)\b", re.I),
    re.compile(r"\bentry[\s\-]?level\s+(?:role|position|opportunity|candidates?)\b", re.I),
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
    r"\bsoftware\s+(?:development\s+)?engineer\s+(?:ii|iii|iv|2|3|4|5)\b",
    r"\b(?:engineer|developer|analyst|scientist|consultant|specialist|associate|designer|technician)\s+(?:ii|iii|iv|v|2|3|4|5)\b",
    r"\b(?:ii|iii|iv)\b",
    r"\bdistinguished\b",
    r"\bfellow\b",
    r"\bexpert\b",
    r"\bpartner\b",
    r"\bteam\s+lead\b",
    r"\btech\s+lead\b",
)

# Anti-consultancy / fake spam title guard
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
    ("CAD / SolidWorks", ["autocad", "solidworks", "catia", "matlab", "simulink"]),
    ("Embedded / VLSI", ["embedded", "verilog", "vlsi", "rtl", "pcb"]),
    ("Accounting / Tally", ["tally", "gaap", "ifrs", "accounting", "reconciliation"]),
    ("Recruiting / ATS", ["sourcing", "recruiting", "talent acquisition"]),
    ("Communication", ["stakeholder management", "communication", "negotiation"]),
]

# Exact 8 FresherATS sectors
VALID_CATEGORIES = {
    "Software Engineering",
    "Data & Analytics",
    "AI & ML",
    "Cloud, DevOps & QA",
    "Product & Design",
    "Finance, Risk & Legal",
    "Business, Ops & Marketing",
    "Core Engineering & Internships",
}


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = unescape(raw)
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", text, flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def is_direct_ats_url(url: str) -> bool:
    """Reject empty, non-HTTP, and all blocked third-party aggregator / middleman domains."""
    raw = (url or "").strip()
    if not raw:
        return False
    try:
        parsed = urlparse(raw)
    except Exception:
        return False
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    if host.startswith("www."):
        host = host[4:]
    for blocked in BLOCKED_AGGREGATOR_DOMAINS:
        if host == blocked or host.endswith(f".{blocked}"):
            return False
    return True


def canonicalize_apply_url(url: str) -> str:
    """Strip tracking query params, fragments, and trailing slashes for strict URL deduplication."""
    raw = (url or "").strip()
    if not raw:
        return ""
    try:
        parsed = urlparse(raw)
        scheme = (parsed.scheme or "https").lower()
        netloc = (parsed.netloc or "").lower()
        if netloc.endswith(":443") and scheme == "https":
            netloc = netloc[:-4]
        elif netloc.endswith(":80") and scheme == "http":
            netloc = netloc[:-3]
        path = re.sub(r"/{2,}", "/", parsed.path or "/")
        if len(path) > 1 and path.endswith("/"):
            path = path[:-1]
        clean_params = [
            (k, v)
            for k, v in parse_qsl(parsed.query, keep_blank_values=False)
            if k.lower() not in TRACKING_QUERY_PARAMS
            and not k.lower().startswith("utm_")
        ]
        clean_params.sort()
        query = urlencode(clean_params)
        return urlunparse((scheme, netloc, path, "", query, ""))
    except Exception:
        return raw


def dedupe_signature(company_name: str, title: str, location: str) -> str:
    """Canonical SHA-1 hash of (company, normalized title, normalized location)."""
    def _norm(val: str) -> str:
        s = re.sub(r"[^a-z0-9]+", " ", (val or "").lower()).strip()
        return re.sub(r"\s+", " ", s)

    key = f"{_norm(company_name)}|{_norm(title)}|{_norm(location)}"
    return hashlib.sha1(key.encode("utf-8")).hexdigest()


def matches_india_or_remote(location: str) -> tuple[bool, bool]:
    """Return (is_eligible, is_remote) for strict India cities or Global/India/APAC Remote."""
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
            r"(,\s*(us|uk|ca|de|fr|it|es|nl|pl|se|swe|au|br|mx|sg|jp|ie)\b|\bamer\b|\bemea\b|\blatam\b)",
            loc,
        ):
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
            "indonesia", "vietnam", "malaysia", "thailand", "taiwan", "korea",
        )
        if any(country in loc for country in non_india_countries) and not any(
            g in loc for g in ("global", "worldwide", "anywhere", "apac")
        ):
            return False, True
        return True, True
    return False, False


def is_entry_level_title(title: str, jd_text: str = "") -> bool:
    """Allow genuine 0–1 yr fresher roles (Tech & Non-Tech); strictly block senior & consultancy spam."""
    t = (title or "").lower()
    if any(re.search(pat, t) for pat in SENIOR_EXCLUSIONS):
        return False
    if any(re.search(pat, t) for pat in CONSULTANCY_SPAM_EXCLUSIONS):
        return False
    if any(re.search(pat, t) for pat in ENTRY_LEVEL_PATTERNS):
        return True
    # Secondary JD check ONLY if title didn't match senior/spam exclusions
    if jd_text:
        snippet = jd_text[:2200]
        if any(p.search(snippet) for p in JD_FRESHER_SIGNAL_PATTERNS):
            return True
    return False


def classify_role_category(title: str, jd_text: str = "") -> str:
    """Categorize every role cleanly into the exact 8 FresherATS sectors."""
    title_l = (title or "").lower()

    # 1. Finance, Risk & Legal
    if re.search(
        r"(chartered\s+accountant|\bca\b|\blegal\b|\bcounsel\b|\battorney\b|\bparalegal\b|\btax\b|\baudit\b|\baccounting\b|\baccountant\b|accounts\s+payable|accounts\s+receivable|controllership|\bfinance\b|\bfinancial\b|investment\s+banking|wealth\s+management|\bcompliance\b|\bgrc\b|\binsurance\b|\brisk\b|\bfraud\b|\bcredit\b|treasury|underwrit|actuar|anti[\s\-]?money|aml\b|\bkyc\b|regulatory|payroll|billing|pricing\s+analyst|cash\s+management|private\s+financing|fund\s+accounting|valuation|equity\s+research|\bm\s*&\s*a\b|capital\s+deployment|liquidity|apac\s+markets|global\s+markets|investment\s+analyst|banking\s+analyst|ip\s+analyst|patent\s+analyst|corporate\s+development|taxation|fp&a|fpa\b|collections|reconciliation|bookkeep)",
        title_l,
    ):
        return "Finance, Risk & Legal"

    # 2. Product & Design (check early so "User Experience Design Associate" never falls to Core)
    if re.search(
        r"(product\s+manage|product\s+owner|product\s+analyst|product\s+design|product\s+ops|ui\s*/\s*ux|\bux\b|user\s+experience|ui\s+design|graphic\s+design|visual\s+design|interaction\s+design|brand\s+design|motion\s+design|content\s+design|design\s+system|user\s+research|\bdesigner\b|\bart\s+direct|video\s+editor|illustrator|creative\s+intern|product\s+specialist)",
        title_l,
    ):
        return "Product & Design"

    # 3. AI & ML
    if re.search(
        r"(machine\s+learning|\bml\b|\bai\b|\bgenai\b|\bllm\b|\bnlp\b|deep\s+learning|computer\s+vision|data\s+scien|research\s+scientist|applied\s+scientist|prompt\s+engineer|reinforcement\s+learning|speech\s+engineer|ai\s+safety|natural\s+language|neural)",
        title_l,
    ):
        return "AI & ML"

    # 4. Data & Analytics
    if re.search(
        r"(data\s+analyst|data\s+engineer|data\s+delivery|data\s+&\s+digital|\banalytics\b|business\s+intelligence|\bbi\b|business\s+analyst|business\s+systems?\s+analyst|systems?\s+analyst|workday\s+analyst|sql\s+analyst|quantitative|\bquant\b|reporting\s+analyst|research\s+analyst|market\s+research|insights?\s+analyst|etl\b|data\s+ops|data\s+governance|data\s+management|data\s+quality|statistical|economist|pricing\s+analytics|epidemiology\s+analyst|value\s+analyst|spot\s+analyst|field\s+reporting|insights\b|data\s+associate|database\s+design|decision\s+scien)",
        title_l,
    ):
        return "Data & Analytics"

    # 5. Cloud, DevOps & QA
    if re.search(
        r"(devops|\bsre\b|site\s+reliability|\bcloud\b|infrastructure|platform\s+engineer|kubernetes|cyber\s*security|infosec|security\s+engineer|security\s+analyst|\bsoc\b|network\s+engineer|systems?\s+administrator|sysadmin|linux\s+engineer|release\s+engineer|build\s+engineer|observability|\bqa\b|\bsdet\b|quality\s+assurance|quality\s+analyst|software\s+test|test\s+engineer|testing\s+engineer|automation\s+test|test\s+automation|performance\s+test|manual\s+test|verification\s+and\s+validation|it\s+support|it\s+analyst|technical\s+support\s+engineer|solutions?\s+engineer|implementation\s+engineer|database\s+admin|\bdba\b|hosting\s+delivery|incident\s+management|enterprise\s+resilience|resilience\s+and\s+incident|sre\b|devsecops|information\s+security|sap\s+basis|sap\s+solman|cloud\s+ops|noc\b)",
        title_l,
    ):
        return "Cloud, DevOps & QA"

    # 6. Software Engineering (check BEFORE generic Support/Ops so "Associate IS Prog Analyst" / "Applications Programming" match cleanly)
    if re.search(
        r"(\bsoftware\b|frontend|front[\s\-]?end|backend|back[\s\-]?end|full[\s\-]?stack|\bdeveloper\b|\bprogrammer\b|\bprogramming\b|\bprog\s+analyst\b|\bsde\b|\bswe\b|\bmobile\b|\bandroid\b|\bios\b|flutter|react\s+native|web\s+engineer|systems?\s+engineer|database\s+engineer|search\s+.*engineer|application\s+engineer|applications?\s+programming|integration\s+engineer|developer\s+experience|dx\s+engineer|devrel|developer\s+advocate|member\s+of\s+technical\s+staff|\bmts\b|solutions?\s+developer|api\s+engineer|compiler|graphics\s+engineer|game\s+engineer|blockchain|web3|solidity|salesforce\s+developer|sap\s+developer|servicenow\s+developer|technology\s+analyst|associate\s+is\s+(?:engineer|analyst)|specialist\s+is\s+|is\s+bus\s+sys|software\s+engineering|tech(?:nology)?\s+associate|java\b|python\b|node\.?js|react\b|golang|typescript|angular|dotnet|\.net\b|c\+\+|abap|mainframe|plm\s+support|mes\s+&\s+digital|sap\s+enablenow)",
        title_l,
    ):
        return "Software Engineering"

    # 7. Core Engineering & Internships (hardware/mech/elec/semiconductor/embedded/manufacturing/R&D)
    if re.search(
        r"(mechanical|electrical|electronics|civil\s+engineer|chemical\s+engineer|industrial\s+engineer|manufacturing|hardware|embedded|firmware|vlsi|\brtl\b|\bpcb\b|semiconductor|silicon|\basic\b|\bfpga\b|verification\s+engineer|physical\s+design|analog\s+design|automotive|powertrain|robotics|mechatronics|aerospace|avionics|thermal|structural|hvac|instrumentation|maintenance\s+engineer|field\s+service|commissioning|plant\s+engineer|process\s+engineer|cad\s+engineer|rf\s+engineer|optical|battery|supply\s+chain\s+engineer|iti\s*[\-–]?\s*trainee|technical\s+associate\s+quality|quality\s+engineer|retrofit|lab\s+applications|airframe|cabinet|cabin\s+|production\s+engineer|research\s+phd\s+intern|research\s+associate|valve\s+instrumentation|study\s+delivery|mes\s*\(|manufacturing\s+execution)",
        title_l,
    ):
        return "Core Engineering & Internships"

    # 8. Business, Ops & Marketing
    if re.search(
        r"(talent\s+acquisition|\brecruiter\b|\brecruiting\b|human\s+resources|\bhr\b|people\s+partner|people\s+operations|people\s+support|people\s+experience|customer\s+support|customer\s+service|customer\s+success|customer\s+care|client\s+support|client\s+service|technical\s+support(?!\s+engineer)|\bsupport\s+associate\b|\bsupport\s+analyst\b|\bcst\b|tele[\s\-]?caller|supply\s+chain|\blogistics\b|\bprocurement\b|resolutions\s+associate|product\s+support|operations|service\s+operation|deal\s+desk|public\s+sector\s+delivery|office\s+coordinator|\badmin(?:istrative)?\b|\bsales\b|business\s+development|\bbdr\b|\bsdr\b|account\s+executive|account\s+associate|account\s+manager|partnerships|revenue|\bsmb\b|inside\s+sales|enterprise\s+sales|\bmarketing\b|\bbrand\b|\bcopywriter\b|content\s+writer|social\s+media|\bseo\b|\bsem\b|growth\b|demand\s+gen|communications|\bpr\b|public\s+relations|community\s+manage|events?\s+|digital\s+media|campaign|merchandising|category\s+associate|catalog|store\s+ops|project\s+coordinator|program\s+coordinator|program\s+management|pmo\b|consulting|consultant|strategy|business\s+associate|general\s+management|founder'?s?\s+office|onboarding|trust\s+&\s+safety|content\s+moderator|vendor\s+manage|field\s+effectiveness|learning\s+technology|efficiency\s+leader|trainee\s+tbm|commercial)",
        title_l,
    ):
        return "Business, Ops & Marketing"

    # Generic intern / graduate / trainee fallback → check JD snippet first, else Core Engineering & Internships
    jd_l = (jd_text or "")[:1200].lower()
    if any(k in jd_l for k in ("machine learning", "deep learning", "pytorch", "tensorflow", "llm", "nlp")):
        return "AI & ML"
    if any(k in jd_l for k in ("power bi", "tableau", "sql analyst", "business intelligence", "data analysis", "data visualization")):
        return "Data & Analytics"
    if any(k in jd_l for k in ("kubernetes", "terraform", "ci/cd", "devops", "playwright", "selenium", "quality assurance")):
        return "Cloud, DevOps & QA"
    if any(k in jd_l for k in ("figma", "wireframe", "ui/ux", "user research", "product roadmap")):
        return "Product & Design"
    if any(k in jd_l for k in ("accounting", "balance sheet", "taxation", "audit", "legal contract", "compliance", "financial modeling")):
        return "Finance, Risk & Legal"
    if any(k in jd_l for k in ("python", "java", "typescript", "javascript", "c++", "software development", "react", "node.js", "rest api")):
        return "Software Engineering"
    if any(k in jd_l for k in ("human resources", "recruitment", "sales pipeline", "marketing campaign", "customer support", "supply chain", "operations", "stakeholder")):
        return "Business, Ops & Marketing"

    return "Core Engineering & Internships"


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
    - classify role_category across the exact 8 FresherATS sectors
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
