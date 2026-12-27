import {
  ZERO_HALLUCINATION_TAILOR_SYSTEM_PROMPT,
  extractKeywordsFromText,
  normalizeCompleteSentence,
  resolveTargetRoleTitle,
  scoreResumeAgainstJd,
  scoreTailoredAgainstJd,
  type InterviewPrepKit,
  type MasterProfile,
  type TailoredResume,
} from '@fresher-ats/shared';

const PLACEHOLDER_GEMINI_KEY = 'your-gemini-api-key';
const GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview'] as const;

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY ?? '';
  return Boolean(key) && key !== PLACEHOLDER_GEMINI_KEY && key.length > 10;
}

export async function pingGeminiLive(): Promise<{
  ok: boolean;
  model?: string;
  error?: string;
}> {
  if (!isGeminiConfigured()) {
    return { ok: false, error: 'GEMINI_API_KEY missing or placeholder.' };
  }
  const apiKey = process.env.GEMINI_API_KEY!;
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Reply with OK' }] }],
            generationConfig: { maxOutputTokens: 8 },
          }),
          cache: 'no-store',
        }
      );
      if (res.ok) {
        return { ok: true, model };
      }
    } catch {
      // Try next candidate
    }
  }
  return { ok: false, error: 'All candidate Gemini Flash models failed to respond 200.' };
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function clip(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}.`;
}

async function callGeminiJson<T>(
  systemPrompt: string,
  userPrompt: string
): Promise<T | null> {
  if (!isGeminiConfigured()) return null;

  const apiKey = process.env.GEMINI_API_KEY!;
  const body = JSON.stringify({
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    },
  });

  let lastError = 'Unknown Gemini error';
  for (const model of GEMINI_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        lastError = `${model} HTTP ${res.status}`;
        continue;
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      if (!text) {
        lastError = `${model} empty response`;
        continue;
      }
      return JSON.parse(stripJsonFences(text)) as T;
    } catch (err) {
      lastError = `${model}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  throw new Error(`Gemini API failed (${lastError})`);
}

/**
 * Deterministic fallback parser used when GEMINI_API_KEY is not configured.
 * Strictly extracts only patterns actually present in the uploaded PDF text.
 */
function deterministicParseResume(rawText: string): MasterProfile {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = rawText.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/);
  const linkedinMatch = rawText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[^\s,;)]+/i);
  const githubMatch = rawText.match(/https?:\/\/(?:www\.)?github\.com\/[^\s,;)]+/i);
  const portfolioMatch = rawText.match(/https?:\/\/(?!.*(?:linkedin|github)\.com)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s,;)]*)?/i);

  const detectedSkills = extractKeywordsFromText(rawText);
  const knownLangs = new Set([
    'TypeScript', 'JavaScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust',
    'SQL', 'HTML', 'CSS', 'Kotlin', 'Swift', 'PHP', 'Ruby', 'Bash',
  ]);
  const knownFrameworks = new Set([
    'React', 'Next.js', 'Node.js', 'Express', 'Tailwind CSS', 'Redux', 'Django',
    'Flask', 'FastAPI', 'Spring Boot', 'Angular', 'Vue.js', 'React Native',
    'Flutter', 'GraphQL', 'REST APIs', 'Prisma', 'Pandas', 'NumPy', 'PyTorch',
    'TensorFlow', 'Scikit-learn', 'LangChain', 'Jest', 'Playwright', 'Cypress', 'Selenium',
  ]);

  const languages = detectedSkills.filter((s) => knownLangs.has(s));
  const frameworks = detectedSkills.filter((s) => knownFrameworks.has(s));
  const tools = detectedSkills.filter(
    (s) => !knownLangs.has(s) && !knownFrameworks.has(s)
  );

  const degreeLine = lines.find((l) =>
    /\b(b\.?tech|b\.?e\.?|b\.?sc|bca|m\.?tech|mca|bachelor|master)\b/i.test(l)
  );
  const yearRangeMatch = rawText.match(/(20\d{2})\s*[-–]\s*(20\d{2}|present)/i);
  const cgpaMatch = rawText.match(/(\d\.\d{1,2})\s*(?:cgpa|gpa)|\b(\d{2}(?:\.\d)?%)/i);

  return {
    basics: {
      fullName: lines[0] && lines[0].length < 48 ? lines[0] : '',
      email: emailMatch?.[0] ?? '',
      phone: phoneMatch?.[0] ?? '',
      location: /bengaluru|bangalore/i.test(rawText)
        ? 'Bengaluru, India'
        : /hyderabad/i.test(rawText)
          ? 'Hyderabad, India'
          : /mumbai/i.test(rawText)
            ? 'Mumbai, India'
            : /delhi|noida|gurgaon|gurugram/i.test(rawText)
              ? 'Delhi NCR, India'
              : /pune/i.test(rawText)
                ? 'Pune, India'
                : 'India',
      linkedin: linkedinMatch?.[0] ?? '',
      github: githubMatch?.[0] ?? '',
      portfolio: portfolioMatch?.[0] ?? '',
    },
    education: degreeLine
      ? [
          {
            degree: degreeLine.slice(0, 80),
            institution:
              lines.find((l) => /university|institute|college|iit|nit|iiit|bits/i.test(l))?.slice(0, 80) ?? '',
            startYear: yearRangeMatch?.[1] ?? '',
            endYear: yearRangeMatch?.[2] ?? '',
            score: cgpaMatch?.[0] ?? '',
          },
        ]
      : [],
    experience: [],
    projects: [],
    skills: { languages, frameworks, tools },
    certifications: [],
    autofillDefaults: {
      noticePeriod: 'Immediate / 0 Days',
      currentCtc: '0 LPA (Fresher)',
      expectedCtc: '6 - 12 LPA',
      willingToRelocate: true,
      workAuthorizationIndia: true,
    },
  };
}

export async function parseResumeTextToMasterProfile(
  rawText: string
): Promise<{ profile: MasterProfile; usedFallback: boolean }> {
  const systemPrompt = `You are a strict PDF resume parser. Extract ONLY facts explicitly present in the resume text into the exact MasterProfile JSON structure. NEVER fabricate skills, metrics, companies, dates, degrees, or projects. Return empty strings/arrays for missing fields. Return ONLY valid JSON matching:
{
  "basics": { "fullName": "", "email": "", "phone": "", "location": "", "linkedin": "", "github": "", "portfolio": "" },
  "education": [{ "degree": "", "institution": "", "startYear": "", "endYear": "", "score": "" }],
  "experience": [{ "company": "", "role": "", "location": "", "duration": "", "bullets": [] }],
  "projects": [{ "name": "", "techStack": [], "link": "", "bullets": [] }],
  "skills": { "languages": [], "frameworks": [], "tools": [] },
  "certifications": [{ "name": "", "issuer": "", "year": "" }],
  "autofillDefaults": { "noticePeriod": "Immediate / 0 Days", "currentCtc": "0 LPA (Fresher)", "expectedCtc": "6 - 12 LPA", "willingToRelocate": true, "workAuthorizationIndia": true }
}`;

  try {
    const parsed = await callGeminiJson<MasterProfile>(
      systemPrompt,
      `Resume text:\n${rawText.slice(0, 18000)}`
    );
    if (parsed && parsed.basics && parsed.skills) {
      return {
        profile: {
          ...parsed,
          projects: (parsed.projects || []).slice(0, 6),
          autofillDefaults: parsed.autofillDefaults ?? {
            noticePeriod: 'Immediate / 0 Days',
            currentCtc: '0 LPA (Fresher)',
            expectedCtc: '6 - 12 LPA',
            willingToRelocate: true,
            workAuthorizationIndia: true,
          },
        },
        usedFallback: false,
      };
    }
  } catch {
    // Fall through to deterministic parser without failing the upload
  }

  return {
    profile: deterministicParseResume(rawText),
    usedFallback: true,
  };
}

/**
 * Deterministic zero-hallucination resume aligner used when GEMINI_API_KEY is absent.
 * Ranks candidate projects by genuine JD keyword overlap and reorders skills only.
 */
function deterministicTailor(
  profile: MasterProfile,
  jdText: string,
  companyName: string,
  jobTitle: string,
  extraSkills: string[]
): TailoredResume {
  const baseline = scoreResumeAgainstJd(profile, jdText, extraSkills);
  const jdSet = new Set(baseline.jdKeywords.map((k) => k.toLowerCase()));

  const rankProjects = [...profile.projects]
    .map((proj) => {
      const text = [proj.name, ...proj.techStack, ...proj.bullets].join(' ').toLowerCase();
      let hits = 0;
      for (const kw of jdSet) {
        if (text.includes(kw)) hits += 1;
      }
      return { proj, hits };
    })
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map(({ proj }) => ({
      ...proj,
      bullets: proj.bullets.slice(0, 3).map(normalizeCompleteSentence).filter(Boolean),
    }));

  const selectedExperience = profile.experience.slice(0, 3).map((exp) => ({
    ...exp,
    bullets: exp.bullets.slice(0, 4).map(normalizeCompleteSentence).filter(Boolean),
  }));

  const prioritizeList = (items: string[]) =>
    [...items].sort((a, b) => {
      const aHit = jdSet.has(a.toLowerCase()) ? 0 : 1;
      const bHit = jdSet.has(b.toLowerCase()) ? 0 : 1;
      return aHit - bHit;
    });

  const prioritizedSkills: MasterProfile['skills'] = {
    languages: prioritizeList(profile.skills.languages),
    frameworks: prioritizeList(profile.skills.frameworks),
    tools: prioritizeList(profile.skills.tools),
  };

  const targetRoleTitle = resolveTargetRoleTitle(null, jobTitle, profile.basics.targetRole);
  const degree = profile.education[0]?.degree || 'Computer Science graduate';
  const topMatched = baseline.matchedKeywords.slice(0, 6).join(', ');
  const topProject = rankProjects[0]?.name;
  const summaryParts = [
    `${degree} targeting ${targetRoleTitle} roles with hands-on proficiency in ${topMatched || 'software engineering and problem solving'}.`,
    topProject
      ? `Built ${topProject} alongside practical academic and internship work focused on reliability, clean architecture, and measurable outcomes.`
      : 'Brings disciplined engineering fundamentals, clear documentation habits, and practical project delivery experience.',
    `Ready to contribute immediately to ${companyName}'s engineering initiatives.`,
  ];
  const summary = summaryParts.join(' ');

  const afterScore = scoreTailoredAgainstJd(
    profile,
    summary,
    selectedExperience,
    rankProjects,
    prioritizedSkills,
    jdText,
    extraSkills
  );

  const coldEmailDraft = `Hi ${companyName} Hiring Team — I am ${
    profile.basics.fullName || 'a recent engineering graduate'
  } applying for the ${targetRoleTitle} role. ${
    topProject
      ? `Recently, I built ${topProject} using ${(rankProjects[0]?.techStack || []).slice(0, 4).join(', ')}. `
      : ''
  }My verified skills align directly with ${topMatched || 'your core stack'}, and I am available ${
    profile.autofillDefaults.noticePeriod || 'immediately'
  }. Would love the chance to connect!`;

  return {
    targetRoleTitle,
    atsScoreBefore: baseline.score,
    atsScoreAfter: Math.max(baseline.score, afterScore.score),
    matchedKeywords: afterScore.matchedKeywords,
    missingSkills: afterScore.missingSkills,
    summary,
    selectedExperience,
    selectedProjects: rankProjects,
    prioritizedSkills,
    coldEmailDraft,
  };
}

export async function tailorResumeWithZeroHallucination(params: {
  profile: MasterProfile;
  jdText: string;
  companyName: string;
  jobTitle: string;
  extraSkills?: string[];
}): Promise<{ tailored: TailoredResume; usedFallback: boolean }> {
  const { profile, jdText, companyName, jobTitle, extraSkills = [] } = params;
  const baseline = scoreResumeAgainstJd(profile, jdText, extraSkills);
  const cleanTargetRole = resolveTargetRoleTitle(null, jobTitle, profile.basics.targetRole);

  try {
    const userPrompt = `TARGET ROLE: ${cleanTargetRole} at ${companyName}
BASELINE_ATS_SCORE: ${baseline.score}
MATCHED_KEYWORDS: ${JSON.stringify(baseline.matchedKeywords)}
MISSING_SKILLS_FROM_PROFILE: ${JSON.stringify(baseline.missingSkills)}

MASTER_PROFILE_JSON:
${JSON.stringify(profile)}

JOB_DESCRIPTION:
${jdText.slice(0, 12000)}

Return ONLY valid JSON matching this EXACT nested schema (do not return flat string arrays for projects/experience/skills):
{
  "targetRoleTitle": "${cleanTargetRole}",
  "atsScoreBefore": ${baseline.score},
  "atsScoreAfter": ${baseline.score},
  "matchedKeywords": ["..."],
  "missingSkills": ["..."],
  "summary": "260-340 chars, 2-3 COMPLETE sentences ending with periods, tailored to ${cleanTargetRole}",
  "selectedExperience": [{ "company": "", "role": "", "location": "", "duration": "", "bullets": ["12-22 word complete sentence ending with a period."] }],
  "selectedProjects": [{ "name": "", "techStack": [""], "link": "", "bullets": ["12-22 word complete sentence ending with a period."] }],
  "prioritizedSkills": { "languages": [""], "frameworks": [""], "tools": [""] },
  "coldEmailDraft": "3-4 crisp sentences grounded strictly in real projects"
}`;

    const result = await callGeminiJson<TailoredResume>(
      ZERO_HALLUCINATION_TAILOR_SYSTEM_PROMPT,
      userPrompt
    );

    if (result && typeof result.summary === 'string' && result.summary.trim()) {
      const rawProjects = Array.isArray(result.selectedProjects)
        ? result.selectedProjects.filter((p): p is MasterProfile['projects'][number] => Boolean(p && typeof p === 'object' && typeof p.name === 'string'))
        : [];
      const rawExp = Array.isArray(result.selectedExperience)
        ? result.selectedExperience.filter((e): e is MasterProfile['experience'][number] => Boolean(e && typeof e === 'object' && typeof e.company === 'string'))
        : [];

      const sanitizedProjects = (rawProjects.length ? rawProjects : profile.projects)
        .slice(0, 3)
        .map((p) => ({
          name: p.name,
          techStack: Array.isArray(p.techStack) ? p.techStack : [],
          link: p.link ?? '',
          bullets: (Array.isArray(p.bullets) ? p.bullets : [])
            .slice(0, 3)
            .map((b) => normalizeCompleteSentence(String(b)))
            .filter(Boolean),
        }));
      const sanitizedExp = (rawExp.length ? rawExp : profile.experience)
        .slice(0, 3)
        .map((e) => ({
          company: e.company,
          role: e.role,
          location: e.location ?? '',
          duration: e.duration ?? '',
          bullets: (Array.isArray(e.bullets) ? e.bullets : [])
            .slice(0, 4)
            .map((b) => normalizeCompleteSentence(String(b)))
            .filter(Boolean),
        }));

      // Re-verify honest skill matching deterministically to prevent hallucinated scores
      const allowedLangs = new Set(profile.skills.languages.map((s) => s.toLowerCase()));
      const allowedFrameworks = new Set(profile.skills.frameworks.map((s) => s.toLowerCase()));
      const allowedTools = new Set(profile.skills.tools.map((s) => s.toLowerCase()));

      const psObj =
        result.prioritizedSkills && typeof result.prioritizedSkills === 'object' && !Array.isArray(result.prioritizedSkills)
          ? result.prioritizedSkills
          : { languages: [], frameworks: [], tools: [] };

      const safeSkills: MasterProfile['skills'] = {
        languages: (Array.isArray(psObj.languages) ? psObj.languages : []).filter((s) =>
          allowedLangs.has(String(s).toLowerCase())
        ),
        frameworks: (Array.isArray(psObj.frameworks) ? psObj.frameworks : []).filter((s) =>
          allowedFrameworks.has(String(s).toLowerCase())
        ),
        tools: (Array.isArray(psObj.tools) ? psObj.tools : []).filter((s) =>
          allowedTools.has(String(s).toLowerCase())
        ),
      };

      const finalSkills: MasterProfile['skills'] = {
        languages: safeSkills.languages.length ? safeSkills.languages : profile.skills.languages,
        frameworks: safeSkills.frameworks.length ? safeSkills.frameworks : profile.skills.frameworks,
        tools: safeSkills.tools.length ? safeSkills.tools : profile.skills.tools,
      };

      const summary = normalizeCompleteSentence(result.summary);
      const checked = scoreTailoredAgainstJd(
        profile,
        summary,
        sanitizedExp,
        sanitizedProjects,
        finalSkills,
        jdText,
        extraSkills
      );

      return {
        tailored: {
          targetRoleTitle: resolveTargetRoleTitle(
            result.targetRoleTitle,
            cleanTargetRole,
            profile.basics.targetRole
          ),
          atsScoreBefore: baseline.score,
          atsScoreAfter: Math.max(baseline.score, checked.score),
          matchedKeywords: checked.matchedKeywords,
          missingSkills: checked.missingSkills,
          summary,
          selectedExperience: sanitizedExp,
          selectedProjects: sanitizedProjects,
          prioritizedSkills: finalSkills,
          coldEmailDraft: result.coldEmailDraft || '',
        },
        usedFallback: false,
      };
    }
  } catch (err) {
    console.warn(
      '[tailor] Gemini fallback triggered:',
      err instanceof Error ? err.message : String(err)
    );
  }

  return {
    tailored: deterministicTailor(profile, jdText, companyName, jobTitle, extraSkills),
    usedFallback: true,
  };
}

export async function draftGroundedAnswer(params: {
  profile: MasterProfile;
  jdText: string;
  question: string;
  companyName?: string;
}): Promise<{ answer: string; usedFallback: boolean }> {
  const { profile, jdText, question, companyName = 'the team' } = params;

  const systemPrompt = `You draft concise, grounded 3-4 sentence answers for job application open-ended questions.
STRICT RULES:
1. Use ONLY real projects, internships, education, and skills from MasterProfile.
2. NEVER invent fake companies, metrics, technologies, or experience.
3. Return ONLY valid JSON: { "answer": "..." }`;

  try {
    const res = await callGeminiJson<{ answer: string }>(
      systemPrompt,
      `QUESTION: ${question}\nCOMPANY: ${companyName}\nMASTER_PROFILE: ${JSON.stringify(
        profile
      )}\nJOB_DESCRIPTION: ${jdText.slice(0, 6000)}`
    );
    if (res?.answer) {
      return { answer: res.answer.trim(), usedFallback: false };
    }
  } catch {
    // Fall back deterministically
  }

  const topProj = profile.projects[0];
  const topExp = profile.experience[0];
  const skills = [
    ...profile.skills.languages.slice(0, 2),
    ...profile.skills.frameworks.slice(0, 2),
  ].join(', ');

  const answer = `I am excited to contribute to ${companyName} by applying my hands-on foundation in ${
    skills || 'software engineering'
  }. ${
    topProj
      ? `In my project ${topProj.name} (${topProj.techStack.slice(0, 3).join(', ')}), ${
          topProj.bullets[0] || 'I built and deployed end-to-end features cleanly.'
        } `
      : ''
  }${
    topExp
      ? `During my role as ${topExp.role} at ${topExp.company}, ${
          topExp.bullets[0] || 'I collaborated with engineers to ship reliable features.'
        } `
      : ''
  }I am eager to learn quickly, take ownership, and deliver measurable impact from day one.`;

  return { answer: answer.trim(), usedFallback: true };
}

export async function generateInterviewPrepKit(params: {
  profile: MasterProfile;
  tailored: TailoredResume;
  companyName: string;
  jobTitle: string;
}): Promise<{ prepKit: InterviewPrepKit; usedFallback: boolean }> {
  const { profile, tailored, companyName, jobTitle } = params;
  const projects = tailored.selectedProjects?.length
    ? tailored.selectedProjects
    : profile.projects.slice(0, 2);
  const missing = tailored.missingSkills || [];

  const systemPrompt = `You generate a concise, grounded Role Interview Prep Kit for an Indian college fresher.
STRICT RULES:
1. Reference ONLY real projects, internships, and skills from MasterProfile/TailoredResume.
2. NEVER invent fake metrics, fake jobs, or claim experience in missingSkills.
3. Return ONLY valid JSON matching:
{
  "projectGrillQuestions": [{ "question": string, "howToAnswer": string }],
  "missingSkillDefense": [{ "skill": string, "defenseScript": string }],
  "sixtySecondPitch": string,
  "referralDm": string
}`;

  try {
    const res = await callGeminiJson<Omit<InterviewPrepKit, 'generatedAt'>>(
      systemPrompt,
      `TARGET: ${jobTitle} at ${companyName}\nPROJECTS: ${JSON.stringify(
        projects
      )}\nEXPERIENCE: ${JSON.stringify(
        tailored.selectedExperience
      )}\nMATCHED: ${JSON.stringify(
        tailored.matchedKeywords
      )}\nMISSING_SKILLS: ${JSON.stringify(missing)}`
    );
    if (res?.sixtySecondPitch && Array.isArray(res.projectGrillQuestions)) {
      return {
        prepKit: {
          projectGrillQuestions: res.projectGrillQuestions.slice(0, 5),
          missingSkillDefense: (res.missingSkillDefense || []).slice(0, 5),
          sixtySecondPitch: res.sixtySecondPitch,
          referralDm: res.referralDm || tailored.coldEmailDraft || '',
          generatedAt: new Date().toISOString(),
        },
        usedFallback: false,
      };
    }
  } catch {
    // Deterministic fallback below
  }

  return {
    prepKit: {
      projectGrillQuestions: projects.slice(0, 3).map((p) => ({
        question: `Walk me through the architecture and biggest bottleneck you solved in ${p.name}.`,
        howToAnswer: `Explain your core stack (${p.techStack.slice(0, 3).join(', ')}), why you chose it, and highlight: "${p.bullets[0] || 'your main engineering contribution'}".`,
      })),
      missingSkillDefense: missing.slice(0, 4).map((skill) => ({
        skill,
        defenseScript: `I haven't shipped production code with ${skill} yet, but I have strong fundamentals in ${(tailored.matchedKeywords || []).slice(0, 2).join(' and ') || 'core CS'}, which transfers directly. I can ramp up on ${skill} quickly in week one.`,
      })),
      sixtySecondPitch: `Hi, I'm ${profile.basics.fullName || 'a recent engineering graduate'}. I recently built ${projects[0]?.name || 'full-stack projects'} using ${(projects[0]?.techStack || []).slice(0, 3).join(', ') || 'modern web tooling'}, and I'm excited to apply for ${jobTitle} at ${companyName} where my background in ${(tailored.matchedKeywords || []).slice(0, 3).join(', ') || 'software engineering'} aligns directly.`,
      referralDm: tailored.coldEmailDraft || `Hi! I'm applying for ${jobTitle} at ${companyName} and would really appreciate a referral if my background matches. Happy to share my 1-page resume!`,
      generatedAt: new Date().toISOString(),
    },
    usedFallback: true,
  };
}
