import type { AtsScoreResult, MasterProfile } from './types';

/**
 * Curated canonical skill dictionary used for deterministic client-side ATS
 * keyword extraction and matching across India-first fresher engineering JDs.
 */
const SKILL_ALIASES: Array<{ canonical: string; patterns: string[] }> = [
  // Languages
  { canonical: 'TypeScript', patterns: ['typescript', 'ts'] },
  { canonical: 'JavaScript', patterns: ['javascript', 'js', 'es6', 'ecmascript'] },
  { canonical: 'Python', patterns: ['python', 'python3'] },
  { canonical: 'Java', patterns: ['java'] },
  { canonical: 'C++', patterns: ['c++', 'cpp'] },
  { canonical: 'C#', patterns: ['c#', 'csharp', '.net'] },
  { canonical: 'Go', patterns: ['golang', 'go language'] },
  { canonical: 'Rust', patterns: ['rust'] },
  { canonical: 'SQL', patterns: ['sql'] },
  { canonical: 'HTML', patterns: ['html', 'html5'] },
  { canonical: 'CSS', patterns: ['css', 'css3'] },
  { canonical: 'Kotlin', patterns: ['kotlin'] },
  { canonical: 'Swift', patterns: ['swift'] },
  { canonical: 'PHP', patterns: ['php'] },
  { canonical: 'Ruby', patterns: ['ruby'] },
  { canonical: 'Bash', patterns: ['bash', 'shell scripting'] },
  // Frameworks & Libraries
  { canonical: 'React', patterns: ['react', 'reactjs', 'react.js'] },
  { canonical: 'Next.js', patterns: ['next.js', 'nextjs'] },
  { canonical: 'Node.js', patterns: ['node.js', 'nodejs', 'node'] },
  { canonical: 'Express', patterns: ['express', 'expressjs', 'express.js'] },
  { canonical: 'Tailwind CSS', patterns: ['tailwind', 'tailwindcss', 'tailwind css'] },
  { canonical: 'Redux', patterns: ['redux', 'redux toolkit'] },
  { canonical: 'Django', patterns: ['django'] },
  { canonical: 'Flask', patterns: ['flask'] },
  { canonical: 'FastAPI', patterns: ['fastapi', 'fast api'] },
  { canonical: 'Spring Boot', patterns: ['spring boot', 'springboot'] },
  { canonical: 'Angular', patterns: ['angular', 'angularjs'] },
  { canonical: 'Vue.js', patterns: ['vue', 'vue.js', 'vuejs'] },
  { canonical: 'React Native', patterns: ['react native'] },
  { canonical: 'Flutter', patterns: ['flutter'] },
  { canonical: 'GraphQL', patterns: ['graphql'] },
  { canonical: 'REST APIs', patterns: ['rest api', 'rest apis', 'restful', 'rest'] },
  { canonical: 'gRPC', patterns: ['grpc'] },
  { canonical: 'Prisma', patterns: ['prisma'] },
  { canonical: 'Pandas', patterns: ['pandas'] },
  { canonical: 'NumPy', patterns: ['numpy'] },
  { canonical: 'PyTorch', patterns: ['pytorch'] },
  { canonical: 'TensorFlow', patterns: ['tensorflow'] },
  { canonical: 'Scikit-learn', patterns: ['scikit-learn', 'sklearn'] },
  { canonical: 'LangChain', patterns: ['langchain'] },
  { canonical: 'Jest', patterns: ['jest'] },
  { canonical: 'Playwright', patterns: ['playwright'] },
  { canonical: 'Cypress', patterns: ['cypress'] },
  { canonical: 'Selenium', patterns: ['selenium'] },
  // Databases & Storage
  { canonical: 'PostgreSQL', patterns: ['postgresql', 'postgres'] },
  { canonical: 'MySQL', patterns: ['mysql'] },
  { canonical: 'MongoDB', patterns: ['mongodb', 'mongo'] },
  { canonical: 'Redis', patterns: ['redis'] },
  { canonical: 'Firebase', patterns: ['firebase', 'firestore'] },
  { canonical: 'Supabase', patterns: ['supabase'] },
  { canonical: 'DynamoDB', patterns: ['dynamodb'] },
  { canonical: 'Elasticsearch', patterns: ['elasticsearch'] },
  { canonical: 'Kafka', patterns: ['kafka', 'apache kafka'] },
  // Cloud, DevOps & Tools
  { canonical: 'Git', patterns: ['git', 'github', 'gitlab'] },
  { canonical: 'Docker', patterns: ['docker', 'containerization'] },
  { canonical: 'Kubernetes', patterns: ['kubernetes', 'k8s'] },
  { canonical: 'AWS', patterns: ['aws', 'amazon web services', 'ec2', 's3', 'lambda'] },
  { canonical: 'GCP', patterns: ['gcp', 'google cloud', 'cloud run'] },
  { canonical: 'Azure', patterns: ['azure', 'microsoft azure'] },
  { canonical: 'CI/CD', patterns: ['ci/cd', 'cicd', 'github actions', 'jenkins'] },
  { canonical: 'Terraform', patterns: ['terraform'] },
  { canonical: 'Linux', patterns: ['linux', 'unix'] },
  { canonical: 'Nginx', patterns: ['nginx'] },
  { canonical: 'Vercel', patterns: ['vercel'] },
  { canonical: 'Postman', patterns: ['postman'] },
  { canonical: 'Figma', patterns: ['figma'] },
  { canonical: 'Jira', patterns: ['jira'] },
  { canonical: 'Vite', patterns: ['vite'] },
  { canonical: 'Webpack', patterns: ['webpack'] },
  // Core CS & Engineering Concepts
  { canonical: 'Data Structures', patterns: ['data structures', 'dsa'] },
  { canonical: 'Algorithms', patterns: ['algorithms', 'algorithmic'] },
  { canonical: 'OOP', patterns: ['oop', 'object oriented', 'object-oriented'] },
  { canonical: 'System Design', patterns: ['system design', 'distributed systems'] },
  { canonical: 'Microservices', patterns: ['microservices', 'microservice'] },
  { canonical: 'WebSockets', patterns: ['websocket', 'websockets'] },
  { canonical: 'OAuth', patterns: ['oauth', 'jwt', 'authentication'] },
  { canonical: 'Agile', patterns: ['agile', 'scrum'] },
  { canonical: 'Unit Testing', patterns: ['unit testing', 'unit tests', 'tdd'] },
  { canonical: 'LLM', patterns: ['llm', 'large language model', 'generative ai', 'genai', 'gemini', 'openai'] },
  { canonical: 'RAG', patterns: ['rag', 'retrieval augmented', 'embeddings', 'vector database'] },
  { canonical: 'Machine Learning', patterns: ['machine learning', 'ml'] },
  { canonical: 'Data Visualization', patterns: ['power bi', 'tableau', 'data visualization', 'matplotlib'] },
  { canonical: 'Excel', patterns: ['excel', 'spreadsheets'] },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(haystack: string, term: string): boolean {
  const normalized = term.toLowerCase().trim();
  if (!normalized) return false;
  // Special handling for symbols like c++, c#, .net, node.js, ci/cd
  if (/[^a-z0-9\s]/.test(normalized)) {
    const escaped = escapeRegex(normalized);
    const pattern = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
    return pattern.test(haystack);
  }
  const pattern = new RegExp(`\\b${escapeRegex(normalized)}\\b`, 'i');
  return pattern.test(haystack);
}

/**
 * Extracts canonical technical keywords present in a raw job description string.
 */
export function extractKeywordsFromText(text: string): string[] {
  if (!text || !text.trim()) return [];
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const entry of SKILL_ALIASES) {
    if (entry.patterns.some((p) => containsTerm(lower, p))) {
      found.push(entry.canonical);
    }
  }
  return found;
}

/**
 * Flattens all truthful candidate text from MasterProfile (no fabrication).
 */
export function flattenProfileText(profile: MasterProfile): string {
  const parts: string[] = [
    ...profile.skills.languages,
    ...profile.skills.frameworks,
    ...profile.skills.tools,
    ...profile.education.flatMap((e) => [e.degree, e.institution]),
    ...profile.experience.flatMap((e) => [e.company, e.role, ...e.bullets]),
    ...profile.projects.flatMap((p) => [p.name, ...p.techStack, ...p.bullets]),
    ...profile.certifications.flatMap((c) => [c.name, c.issuer]),
  ];
  return parts.filter(Boolean).join(' \n ');
}

/**
 * Extracts canonical skill list from a MasterProfile without inventing skills.
 */
export function extractProfileSkills(profile: MasterProfile): string[] {
  const explicit = [
    ...profile.skills.languages,
    ...profile.skills.frameworks,
    ...profile.skills.tools,
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  const detected = extractKeywordsFromText(flattenProfileText(profile));
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const item of [...explicit, ...detected]) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Deterministic client-side ATS keyword scoring between MasterProfile and raw JD text.
 * Optionally accepts pre-extracted JD skills from the scraper/database.
 */
export function scoreResumeAgainstJd(
  profile: MasterProfile,
  jdText: string,
  extraJdSkills: string[] = []
): AtsScoreResult {
  const extractedFromJd = extractKeywordsFromText(jdText);
  const seenJd = new Set<string>();
  const jdKeywords: string[] = [];

  for (const kw of [...extraJdSkills, ...extractedFromJd]) {
    const clean = kw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seenJd.has(key)) {
      seenJd.add(key);
      jdKeywords.push(clean);
    }
  }

  if (jdKeywords.length === 0) {
    return {
      score: 50,
      matchedKeywords: [],
      missingSkills: [],
      jdKeywords: [],
    };
  }

  const profileCorpus = flattenProfileText(profile).toLowerCase();
  const explicitSkillsLower = new Set(
    [
      ...profile.skills.languages,
      ...profile.skills.frameworks,
      ...profile.skills.tools,
    ].map((s) => s.toLowerCase().trim())
  );

  const matchedKeywords: string[] = [];
  const missingSkills: string[] = [];

  for (const keyword of jdKeywords) {
    const kwLower = keyword.toLowerCase();
    const aliasEntry = SKILL_ALIASES.find(
      (a) => a.canonical.toLowerCase() === kwLower
    );

    const directMatch =
      explicitSkillsLower.has(kwLower) || containsTerm(profileCorpus, kwLower);
    const aliasMatch = aliasEntry
      ? aliasEntry.patterns.some(
          (p) => explicitSkillsLower.has(p) || containsTerm(profileCorpus, p)
        )
      : false;

    if (directMatch || aliasMatch) {
      matchedKeywords.push(keyword);
    } else {
      missingSkills.push(keyword);
    }
  }

  const ratio = matchedKeywords.length / jdKeywords.length;
  // Deterministic bounded score between 0 and 100
  const score = Math.round(ratio * 100);

  return {
    score,
    matchedKeywords,
    missingSkills,
    jdKeywords,
  };
}

/**
 * Scores a TailoredResume snapshot against the target JD to calculate honest after-score.
 */
export function scoreTailoredAgainstJd(
  profile: MasterProfile,
  summary: string,
  selectedExperience: MasterProfile['experience'],
  selectedProjects: MasterProfile['projects'],
  prioritizedSkills: MasterProfile['skills'],
  jdText: string,
  extraJdSkills: string[] = []
): AtsScoreResult {
  const virtualProfile: MasterProfile = {
    ...profile,
    experience: selectedExperience,
    projects: selectedProjects,
    skills: prioritizedSkills,
  };
  const enrichedJd = jdText;
  const base = scoreResumeAgainstJd(virtualProfile, enrichedJd, extraJdSkills);
  // Check summary coverage for any missing keyword that is genuinely inside profile
  if (!summary.trim()) return base;
  const summaryLower = summary.toLowerCase();
  const profileLower = flattenProfileText(profile).toLowerCase();

  const updatedMatched = [...base.matchedKeywords];
  const updatedMissing: string[] = [];

  for (const kw of base.missingSkills) {
    const kwLower = kw.toLowerCase();
    if (containsTerm(summaryLower, kwLower) && containsTerm(profileLower, kwLower)) {
      updatedMatched.push(kw);
    } else {
      updatedMissing.push(kw);
    }
  }

  const total = updatedMatched.length + updatedMissing.length;
  const score = total > 0 ? Math.round((updatedMatched.length / total) * 100) : base.score;
  return {
    score,
    matchedKeywords: updatedMatched,
    missingSkills: updatedMissing,
    jdKeywords: base.jdKeywords,
  };
}

/**
 * Calculates profile completeness readiness score (0..100).
 */
export function calculateProfileReadiness(profile: MasterProfile): {
  percent: number;
  checks: Array<{ label: string; complete: boolean }>;
} {
  const checks = [
    {
      label: 'Personal & contact links',
      complete: Boolean(
        profile.basics.fullName.trim() &&
          profile.basics.email.trim() &&
          profile.basics.phone.trim() &&
          profile.basics.location.trim()
      ),
    },
    {
      label: 'Education details',
      complete: profile.education.length > 0,
    },
    {
      label: 'Projects bank (2+ recommended)',
      complete: profile.projects.length >= 2,
    },
    {
      label: 'Skills categorized',
      complete:
        profile.skills.languages.length +
          profile.skills.frameworks.length +
          profile.skills.tools.length >=
        5,
    },
    {
      label: 'Internships or experience',
      complete: profile.experience.length > 0,
    },
    {
      label: 'India autofill defaults',
      complete: Boolean(
        profile.autofillDefaults.noticePeriod.trim() &&
          profile.autofillDefaults.expectedCtc.trim()
      ),
    },
  ];
  const done = checks.filter((c) => c.complete).length;
  return {
    percent: Math.round((done / checks.length) * 100),
    checks,
  };
}
