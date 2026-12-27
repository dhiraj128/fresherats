"""Strict India/Remote fresher filter, trap/scam detector, and Gemini verifier."""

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

# Entry-level / intern / graduate / 0-1 yr title patterns
ENTRY_LEVEL_PATTERNS = (
    r"\bintern\b",
    r"\binternship\b",
    r"\bco[\s\-]?op\b",
    r"\bfresher\b",
    r"\bgraduate\b",
    r"\bnew\s+grad\b",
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
]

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
    ("Express", ["express.js", "expressjs"]),
    ("Tailwind CSS", ["tailwind"]),
    ("FastAPI", ["fastapi"]),
    ("Django", ["django"]),
    ("Flask", ["flask"]),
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
    ("Terraform", ["terraform"]),
    ("Linux", ["linux"]),
    ("Git", ["git", "github"]),
    ("GraphQL", ["graphql"]),
    ("REST APIs", ["rest api", "restful"]),
    ("Playwright", ["playwright"]),
    ("Cypress", ["cypress"]),
    ("Selenium", ["selenium"]),
    ("Pandas", ["pandas"]),
    ("PyTorch", ["pytorch"]),
    ("TensorFlow", ["tensorflow"]),
    ("LLM", ["llm", "generative ai", "genai"]),
    ("RAG", ["rag", "retrieval augmented"]),
    ("Data Structures", ["data structures", "dsa"]),
    ("Excel", ["excel"]),
    ("Figma", ["figma"]),
]

VALID_CATEGORIES = {
    "Software Engineering",
    "Frontend",
    "Backend",
    "Full Stack",
    "Data & AI",
    "DevOps & Cloud",
    "QA & Testing",
    "Product & Design",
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
    # Use word-boundary regex so "India" does NOT match "Indiana"
    india_pattern = r"\b(" + "|".join(re.escape(k) for k in INDIA_LOCATION_KEYWORDS) + r")\b"
    is_india = bool(re.search(india_pattern, loc))
    if is_india:
        return True, is_remote
    if is_remote:
        if any(phrase in loc for phrase in NON_INDIA_REMOTE_EXCLUSIONS):
            return False, True
        if re.search(r"(,\s*(us|uk|ca|de|fr|it|es|nl|pl|se|swe|au|br|mx|sg|jp|ie)\b|\bamer\b|\bemea\b|\blatam\b|\bapac\b)", loc):
            # Allow APAC remote only when not restricted to non-India country codes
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


NON_TECH_EXCLUSIONS = (
    r"chartered\s+accountant",
    r"\bca\b",
    r"\blegal\b",
    r"\bcounsel\b",
    r"\battorney\b",
    r"\bparalegal\b",
    r"\btax\b",
    r"\baudit\b",
    r"\baccounting\b",
    r"\baccountant\b",
    r"\bpayroll\b",
    r"\bprocurement\b",
    r"talent\s+acquisition",
    r"\brecruiter\b",
    r"\brecruiting\b",
    r"human\s+resources",
    r"\bhr\b",
    r"people\s+partner",
    r"people\s+operations",
    r"\bsales\b",
    r"business\s+development",
    r"\bbdr\b",
    r"\bsdr\b",
    r"account\s+executive",
    r"\bmarketing\b",
    r"\bbrand\b",
    r"\bcopywriter\b",
    r"content\s+writer",
    r"social\s+media",
    r"customer\s+support",
    r"customer\s+service",
    r"technical\s+support",
    r"operations\s+associate",
    r"supply\s+chain",
    r"\blogistics\b",
    r"\bcompliance\b",
    r"office\s+manager",
    r"\breceptionist\b",
    r"\bfacility\b",
    r"\bstore\b",
    r"\bretail\b",
    r"\bmedical\b",
    r"\bnurse\b",
    r"\bclinical\b",
    r"service\s+operation",
    r"tele[\s\-]?caller",
    r"people\s+support",
    r"product\s+support",
    r"investment\s+banking",
    r"wealth\s+management",
    r"controllership",
    r"accounts\s+payable",
    r"insurance",
    r"\bgrc\b",
)

TECH_TITLE_PATTERNS = (
    r"\bsoftware\b",
    r"\bengineer(?:ing)?\b",
    r"\bdeveloper\b",
    r"\bprogrammer\b",
    r"\bsde\b",
    r"\bswe\b",
    r"\bfrontend\b",
    r"\bfront[\s\-]?end\b",
    r"\bbackend\b",
    r"\bback[\s\-]?end\b",
    r"\bfull[\s\-]?stack\b",
    r"\bmobile\b",
    r"\bandroid\b",
    r"\bios\b",
    r"\bdata\b",
    r"\banalytics\b",
    r"\b(?:data|business|risk|product|bi|sql|analytics|quantitative|financial[\s\-]?tech|fintech|fraud|research)\s+analyst\b",
    r"\bmachine\s+learning\b",
    r"\bml\b",
    r"\bai\b",
    r"\bgenai\b",
    r"\bllm\b",
    r"\bdevops\b",
    r"\bsre\b",
    r"\bcloud\b",
    r"\bsecurity\b",
    r"\bcyber\b",
    r"\bqa\b",
    r"\bsdet\b",
    r"\btest(?:ing|er)?\b",
    r"\bautomation\b",
    r"product\s+manage(?:ment|r)",
    r"product\s+design",
    r"\bui\s*/\s*ux\b",
    r"\bux\b",
    r"\bui\s+design",
    r"\bsystems\b",
    r"\bplatform\b",
    r"\bdatabase\b",
    r"\bbi\b",
    r"\bresearch\b",
)

JD_TECH_SKILL_SIGNALS = (
    "TypeScript", "JavaScript", "Python", "Java", "C++", "C#", "Go", "Rust",
    "SQL", "React", "Next.js", "Node.js", "FastAPI", "Django", "Flask",
    "Spring Boot", "PostgreSQL", "MySQL", "MongoDB", "Redis", "Kafka",
    "Docker", "Kubernetes", "AWS", "GCP", "Azure", "CI/CD", "Terraform",
    "Linux", "Git", "GraphQL", "REST APIs", "Playwright", "Cypress",
    "Selenium", "Pandas", "PyTorch", "TensorFlow", "LLM", "RAG",
    "Data Structures",
)


def is_tech_role(title: str, jd_text: str = "") -> bool:
    """Reject non-tech titles and require a positive tech/data/product/design signal."""
    t = (title or "").lower()
    if any(re.search(pat, t) for pat in NON_TECH_EXCLUSIONS):
        return False
    if any(re.search(pat, t) for pat in TECH_TITLE_PATTERNS):
        return True
    # Allow ambiguous generic intern/trainee/grad titles (NOT "Associate") ONLY when JD requires coding/SQL/data skills
    if jd_text and re.search(r"\b(intern|internship|trainee|graduate|new\s+grad|campus|apprentice)\b", t):
        found = extract_skills_deterministic(jd_text)
        tech_hits = [s for s in found if s in JD_TECH_SKILL_SIGNALS]
        if len(tech_hits) >= 2:
            return True
    return False


def is_entry_level_title(title: str, jd_text: str = "") -> bool:
    t = (title or "").lower()
    if any(re.search(pat, t) for pat in SENIOR_EXCLUSIONS):
        return False
    if any(re.search(pat, t) for pat in NON_TECH_EXCLUSIONS):
        return False
    if not any(re.search(pat, t) for pat in ENTRY_LEVEL_PATTERNS):
        return False
    # If jd_text is supplied, enforce full tech/data/product/design verification
    if jd_text:
        return is_tech_role(title, jd_text)
    return True


def classify_role_category(title: str, jd_text: str) -> str | None:
    if not is_tech_role(title, jd_text):
        return None
    title_l = (title or "").lower()
    # Prioritize explicit title signals before inspecting JD body so "Hevo Data: SDE I" stays Software Engineering
    for source_text in (title_l, f"{title_l} {(jd_text or '')[:300].lower()}"):
        if any(k in source_text for k in ("data scientist", "data engineer", "data analyst", "data science", "machine learning", "ml ", " ai ", "analytics", "nlp", "business intelligence", " bi ")):
            return "Data & AI"
        if any(k in source_text for k in ("frontend", "front-end", "ui engineer", "react", "angular", "vue")):
            return "Frontend"
        if any(k in source_text for k in ("backend", "back-end", "api engineer", "distributed", "golang", "spring boot")):
            return "Backend"
        if any(k in source_text for k in ("full stack", "fullstack", "full-stack")):
            return "Full Stack"
        if any(k in source_text for k in ("devops", "sre", "cloud", "infrastructure", "platform", "kubernetes", "security", "cyber")):
            return "DevOps & Cloud"
        if any(k in source_text for k in ("qa", "test", "sdet", "automation", "quality")):
            return "QA & Testing"
        if any(k in source_text for k in ("product manage", "product design", "ui/ux", "ux ", "design")):
            return "Product & Design"
        if source_text is title_l and any(
            re.search(pat, title_l)
            for pat in (
                r"\bsoftware\b",
                r"\bengineer(?:ing)?\b",
                r"\bdeveloper\b",
                r"\bsde\b",
                r"\bswe\b",
                r"\bprogrammer\b",
                r"\bmobile\b",
                r"\bandroid\b",
                r"\bios\b",
                r"\bsystems\b",
                r"\bdatabase\b",
                r"\bresearch\b",
            )
        ):
            return "Software Engineering"
    # Generic intern/trainee that passed JD coding/SQL check
    if len([s for s in extract_skills_deterministic(jd_text) if s in JD_TECH_SKILL_SIGNALS]) >= 2:
        return "Software Engineering"
    return None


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
                "trap_reason": f'Flagged potential bond/pay-to-train clause: "{m.group(0).strip()}".',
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
    - extract top 5 skills
    - classify role_category
    - set is_true_fresher
    - flag hidden 2+ yr requirements or pay-to-train/bond scams in trap_reason
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your-gemini-api-key":
        return detect_trap_deterministic(title, jd_text)

    prompt = (
        "Verify this entry-level job posting for Indian college freshers. "
        "Return ONLY valid JSON with exact keys:\n"
        '{"extracted_skills": string[] (top 5 concise technical skills), '
        '"role_category": one of ["Software Engineering","Frontend","Backend","Full Stack","Data & AI","DevOps & Cloud","QA & Testing","Product & Design"], '
        '"is_true_fresher": boolean (false if JD requires 2+ years experience OR mentions pay-to-train fees, security deposits, unpaid internships, or multi-year bonds), '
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
            if category is None:
                return {
                    "extracted_skills": [],
                    "role_category": None,
                    "is_true_fresher": False,
                    "trap_reason": "Non-tech role excluded by tech/data/product filter.",
                    "used_ai": True,
                }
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
