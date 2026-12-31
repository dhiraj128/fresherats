import type {
  InterviewQuestionReview,
  InterviewRoundMode,
  InterviewScorecard,
  InterviewTurnMessage,
  LinkedInOptimizeResult,
  OutreachResult,
  ProjectUpgradeResult,
  UnifiedMasterProfile,
} from '@/lib/career-types';
import {
  extractDomainFromApplyUrl,
  extractEmailsFromText,
  getAllProfileSkills,
  summarizeProfileForLlm,
} from '@/lib/career-types';

const PLACEHOLDER_GEMINI_KEY = 'your-gemini-api-key';
const GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview'] as const;

export function isCareerLlmConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY ?? '').trim();
  return Boolean(key) && key !== PLACEHOLDER_GEMINI_KEY && key.length > 10;
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Calls Gemini Flash strictly for real structured JSON output.
 * Never returns dummy/stubbed mock text — throws cleanly if the LLM API fails.
 */
async function callGeminiStrictJson<T>(
  systemPrompt: string,
  userPrompt: string,
  options?: { temperature?: number; maxOutputTokens?: number }
): Promise<T> {
  if (!isCareerLlmConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: options?.temperature ?? 0.45,
      responseMimeType: 'application/json',
      maxOutputTokens: options?.maxOutputTokens ?? 2048,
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
        body: payload,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        const errSnippet = (await res.text()).slice(0, 140);
        lastError = `${model} HTTP ${res.status}: ${errSnippet}`;
        continue;
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      if (!text.trim()) {
        lastError = `${model} returned empty output`;
        continue;
      }
      return JSON.parse(stripJsonFences(text)) as T;
    } catch (err) {
      lastError = `${model}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  throw new Error(`AI generation failed (${lastError})`);
}

export async function generateOutreachMessages(params: {
  companyName: string;
  jobTitle: string;
  roleCategory?: string;
  applyUrl?: string;
  jdText: string;
  profile: UnifiedMasterProfile;
  inlineContext?: {
    name?: string;
    college?: string;
    role?: string;
    skills?: string;
    project?: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
  };
  variationSeed?: string;
}): Promise<OutreachResult> {
  const {
    companyName,
    jobTitle,
    roleCategory = '',
    applyUrl = '',
    jdText,
    profile,
    inlineContext,
    variationSeed,
  } = params;

  const college =
    inlineContext?.college?.trim() || profile.education?.[0]?.institution?.trim() || '';
  const candidateName =
    inlineContext?.name?.trim() || profile.basics.fullName?.trim() || 'Candidate';
  const candidateRole =
    inlineContext?.role?.trim() || profile.basics.targetRole?.trim() || jobTitle;
  const linkedinUrl =
    inlineContext?.linkedin?.trim() || profile.basics.linkedin?.trim() || '';
  const githubUrl =
    inlineContext?.github?.trim() || profile.basics.github?.trim() || '';
  const portfolioUrl =
    inlineContext?.portfolio?.trim() || profile.basics.portfolio?.trim() || '';
  const skillsList = inlineContext?.skills?.trim()
    ? inlineContext.skills.trim()
    : getAllProfileSkills(profile).join(', ');
  const profileSummary = summarizeProfileForLlm(profile);

  const extractedEmails = extractEmailsFromText(jdText);
  const companyDomain = extractDomainFromApplyUrl(applyUrl, companyName);
  const suggestedEmails =
    extractedEmails.length > 0
      ? []
      : [`careers@${companyDomain}`, `talent@${companyDomain}`, `hr@${companyDomain}`];

  const systemPrompt = `You write crisp, warm, human, non-robotic outreach messages for Indian college freshers applying directly to tech/business roles.
STRICT RULES:
1. NEVER sound generic, desperate, or overly formal ("Respected Sir/Madam", "I am writing to express my keen interest", "hope this finds you well").
2. Use ONLY real facts, skills, projects, college, and links provided. NEVER invent fake metrics, fake jobs, or fake mutual connections.
3. Keep LinkedIn DMs short (55–95 words each), natural, scannable, and easy for a busy engineer/alumni to say yes to.
4. Keep the Cold Recruiter Email concise (90–145 words), punchy subject line, spotlighting the single strongest matching project + candidate's saved links (if provided).
5. Return ONLY valid JSON with exact keys:
{
  "alumniDm": "message tailored to a college alumni at the company",
  "employeeDm": "message tailored to a peer/team member on the hiring team",
  "emailSubject": "concise specific subject line",
  "emailBody": "clean plain-text email body with line breaks and candidate links at the bottom"
}`;

  const userPrompt = `JOB:
Company: ${companyName}
Role: ${jobTitle} (${roleCategory || 'Direct-ATS'})
JD Excerpt:
${jdText.slice(0, 4500)}

CANDIDATE:
Name: ${candidateName}
College: ${college || 'Not specified'}
Target Role: ${candidateRole}
Skills: ${skillsList || 'Not specified'}
Highlighted Project override: ${inlineContext?.project || 'Pick strongest match from profile'}
LinkedIn: ${linkedinUrl || 'none'}
GitHub: ${githubUrl || 'none'}
Portfolio: ${portfolioUrl || 'none'}
${variationSeed ? `Variation Hint (produce fresh wording): ${variationSeed}` : ''}

Full Profile Summary:
${profileSummary || 'Minimal profile provided — stay honest and concise.'}`;

  const raw = await callGeminiStrictJson<{
    alumniDm?: string;
    employeeDm?: string;
    emailSubject?: string;
    emailBody?: string;
  }>(systemPrompt, userPrompt, { temperature: 0.65, maxOutputTokens: 1400 });

  const alumniDm = String(raw.alumniDm ?? '').trim();
  const employeeDm = String(raw.employeeDm ?? '').trim();
  const emailSubject = String(raw.emailSubject ?? '').trim();
  const emailBody = String(raw.emailBody ?? '').trim();

  if (!alumniDm || !employeeDm || !emailSubject || !emailBody) {
    throw new Error('AI returned incomplete outreach draft. Please retry.');
  }

  const encodedCompany = encodeURIComponent(companyName);
  const alumniKeywords = encodeURIComponent(
    [companyName, college].filter(Boolean).join(' ')
  );
  const employeeKeywords = encodeURIComponent(
    [companyName, roleCategory || jobTitle.split(/\s+/).slice(0, 2).join(' ')].filter(Boolean).join(' ')
  );
  const recruiterKeywords = encodeURIComponent(`${companyName} recruiter OR talent acquisition`);

  return {
    alumniDm,
    employeeDm,
    emailSubject,
    emailBody,
    extractedEmails,
    suggestedEmails,
    companyDomain,
    linkedinAlumniUrl: `https://www.linkedin.com/search/results/people/?keywords=${alumniKeywords}`,
    linkedinEmployeeUrl: `https://www.linkedin.com/search/results/people/?keywords=${employeeKeywords}`,
    linkedinRecruiterUrl: `https://www.linkedin.com/search/results/people/?keywords=${recruiterKeywords || encodedCompany}`,
    generatedAt: new Date().toISOString(),
  };
}

export async function upgradeProjectBullets(params: {
  projectName: string;
  description: string;
  techStack: string;
  impact?: string;
  targetRole?: string;
}): Promise<ProjectUpgradeResult> {
  const systemPrompt = `You are an elite technical resume writer for Indian fresher resumes.
Transform a student's rough project description into EXACTLY 3 crisp, recruiter-ready, ATS-friendly resume bullet points.
STRICT RULES:
1. Start every bullet with a strong past-tense action verb (Engineered, Architected, Automated, Built, Reduced, Integrated, Designed).
2. Weave in the user's real tech stack naturally.
3. NEVER fabricate fake numbers! If the user gave real metrics, include them accurately. If they did NOT supply metrics, use realistic bracketed placeholders like [X%], [N+ users], or [Xms] so the student fills in their real number honestly.
4. Keep each bullet concise (16–28 words), single sentence, ending with a period.
5. Return ONLY valid JSON:
{
  "bullets": ["bullet 1", "bullet 2", "bullet 3"],
  "keywordsHighlighted": ["tech/ATS keyword 1", "..."],
  "metricTip": "1 short line telling the student what real metric to measure and replace inside brackets"
}`;

  const userPrompt = `PROJECT NAME: ${params.projectName}
TARGET ROLE: ${params.targetRole || 'Software Engineer / Analyst Fresher'}
TECH STACK: ${params.techStack || 'Not specified'}
ROUGH DESCRIPTION:
${params.description}
OPTIONAL IMPACT / METRICS PROVIDED:
${params.impact?.trim() || 'None provided — use honest [X%] / [N] placeholders where impactful.'}`;

  const raw = await callGeminiStrictJson<{
    bullets?: unknown;
    keywordsHighlighted?: unknown;
    metricTip?: string;
  }>(systemPrompt, userPrompt, { temperature: 0.35, maxOutputTokens: 1000 });

  const bullets = Array.isArray(raw.bullets)
    ? raw.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 3)
    : [];

  if (bullets.length < 3) {
    throw new Error('AI did not return 3 complete project bullets. Please try again.');
  }

  return {
    bullets,
    keywordsHighlighted: Array.isArray(raw.keywordsHighlighted)
      ? raw.keywordsHighlighted.map((k) => String(k).trim()).filter(Boolean).slice(0, 8)
      : [],
    metricTip:
      String(raw.metricTip ?? '').trim() ||
      'Replace any bracketed placeholders with real measured numbers from your repo, tests, or live demo.',
  };
}

export async function optimizeLinkedInProfile(params: {
  rawProfileText: string;
  targetRole: string;
  candidateProfile?: UnifiedMasterProfile;
  extractedChars?: number;
}): Promise<LinkedInOptimizeResult> {
  const systemPrompt = `You are a recruiter-focused LinkedIn profile strategist specializing in Indian college freshers & early-career hires.
Analyze the candidate's current LinkedIn profile text against their Target Role and produce a sharp, realistic, zero-fluff optimization.
STRICT RULES:
1. Score strictly & honestly (0–100): before score reflects actual gaps (missing keywords, weak headline, generic About, thin proof). After score reflects the realistic uplift from adopting the rewrite.
2. Optimized Headline MUST be under 220 characters, keyword-rich for LinkedIn recruiter search, and grounded strictly in the candidate's real skills/degree/projects.
3. Rewritten About section MUST be first-person, warm, crisp (120–210 words), fresher-authentic — NO cringe buzzwords ("passionate rockstar", "synergy", "visionary").
4. NEVER fabricate fake companies, awards, certifications, or metrics.
5. Return ONLY valid JSON:
{
  "scoreBefore": 58,
  "scoreAfter": 91,
  "scoreBeforeReason": "2 crisp sentences diagnosing exact gaps",
  "scoreAfterReason": "1-2 sentences explaining how the rewrite improves recruiter search & conversion",
  "optimizedHeadline": "...",
  "rewrittenAbout": "...",
  "missingKeywords": ["keyword 1", "keyword 2", ...],
  "quickWins": ["actionable win 1", "actionable win 2", "actionable win 3"]
}`;

  const profileContext = params.candidateProfile
    ? summarizeProfileForLlm(params.candidateProfile)
    : '';

  const userPrompt = `TARGET ROLE: ${params.targetRole}
CURRENT LINKEDIN PROFILE TEXT:
${params.rawProfileText.slice(0, 14000)}

${profileContext ? `SUPPLEMENTARY SAVED PROFILE FACTS (use only if true):\n${profileContext.slice(0, 3500)}` : ''}`;

  const raw = await callGeminiStrictJson<{
    scoreBefore?: number;
    scoreAfter?: number;
    scoreBeforeReason?: string;
    scoreAfterReason?: string;
    optimizedHeadline?: string;
    rewrittenAbout?: string;
    missingKeywords?: unknown;
    quickWins?: unknown;
  }>(systemPrompt, userPrompt, { temperature: 0.35, maxOutputTokens: 2048 });

  const optimizedHeadline = String(raw.optimizedHeadline ?? '').trim();
  const rewrittenAbout = String(raw.rewrittenAbout ?? '').trim();
  if (!optimizedHeadline || !rewrittenAbout) {
    throw new Error('AI returned an incomplete LinkedIn optimization. Please retry.');
  }

  const before = Math.min(95, Math.max(15, Math.round(Number(raw.scoreBefore ?? 55))));
  const after = Math.min(98, Math.max(before + 5, Math.round(Number(raw.scoreAfter ?? 88))));

  return {
    scoreBefore: before,
    scoreAfter: after,
    scoreBeforeReason: String(raw.scoreBeforeReason ?? '').trim(),
    scoreAfterReason: String(raw.scoreAfterReason ?? '').trim(),
    optimizedHeadline,
    rewrittenAbout,
    missingKeywords: Array.isArray(raw.missingKeywords)
      ? raw.missingKeywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 12)
      : [],
    quickWins: Array.isArray(raw.quickWins)
      ? raw.quickWins.map((w) => String(w).trim()).filter(Boolean).slice(0, 3)
      : [],
    extractedChars: params.extractedChars,
  };
}

function getRoundFocusInstructions(mode: InterviewRoundMode, totalQuestions: number): string {
  if (mode === 'project_deep_dive') {
    return `Round Focus: Resume & Project Deep-Dive (${totalQuestions} main questions). Probe architecture decisions, bottlenecks, trade-offs, testing/deployment, and exact personal contribution on the candidate's REAL projects.`;
  }
  if (mode === 'technical') {
    return `Round Focus: Role Technical (${totalQuestions} main questions). Ask practical core fundamentals, debugging scenarios, SQL/API/system thinking, and stack-specific questions matched to the target role and JD.`;
  }
  if (mode === 'hr_behavioral') {
    return `Round Focus: HR & Behavioral (${totalQuestions} main questions). Ask real Indian campus/fresher screening questions (STAR conflict/ownership story, learning from failure, relocation/notice, why this role/company, expectations).`;
  }
  return `Round Focus: Full Mix (${totalQuestions} main questions). Progress naturally: Q1 warm intro/background → Q2–Q3 Project Deep-Dive → Q4–Q5 Role Technical → Q6 Behavioral/HR closing.`;
}

export async function runInterviewTurn(params: {
  targetRole: string;
  companyName: string;
  jdText: string;
  roundMode: InterviewRoundMode;
  totalQuestions: number;
  questionsAsked: number;
  isSample: boolean;
  messages: InterviewTurnMessage[];
  profile: UnifiedMasterProfile;
}): Promise<{
  reply: string;
  topic: string;
  isFollowUp: boolean;
  nextQuestionsAsked: number;
  shouldConclude: boolean;
  instantFeedback?: string;
}> {
  const {
    targetRole,
    companyName,
    jdText,
    roundMode,
    totalQuestions,
    questionsAsked,
    isSample,
    messages,
    profile,
  } = params;

  const isOpener = messages.length === 0;
  const lastCandidateMsg = [...messages].reverse().find((m) => m.role === 'candidate');
  const previousFollowUp = [...messages].reverse().find((m) => m.role === 'interviewer')?.isFollowUp ?? false;
  const isFinalSampleFeedback = isSample && !isOpener;
  const resumeSummary = summarizeProfileForLlm(profile);

  const systemPrompt = isFinalSampleFeedback
    ? `You are a sharp, warm Indian tech interviewer giving instant post-answer coaching on a 1-question interactive demo screening.
Read the candidate's actual answer carefully against the question and their resume.
Return ONLY valid JSON:
{
  "reply": "Warm 1-sentence wrap-up acknowledging one specific thing they said and mentioning what a real panel would probe next (1 targeted follow-up question they can think about).",
  "instantFeedback": "3 crisp sentences: (1) what worked, (2) exact gap/vagueness to fix, (3) one concrete tip to elevate it to interview-ready.",
  "topic": "short 2-3 word label",
  "isFollowUp": true,
  "shouldConclude": true
}`
    : `You are a warm, sharp, experienced Indian Hiring Manager / Tech Interviewer conducting a real live screening interview.
${getRoundFocusInstructions(roundMode, totalQuestions)}

BEHAVIOR & INTELLIGENCE RULES:
1. Sound completely human and conversational — brief natural transitions ("Got it, makes sense.", "Interesting approach —", "Nice, let's zoom into that."). Never robotic or overly long.
2. Read the candidate's actual resume AND their previous answer on every turn.
3. Ask ONLY ONE question per turn. Keep total reply concise (2–4 crisp sentences max) so it sounds great spoken aloud via speech synthesis!
4. ADAPTIVE FOLLOW-UP RULE:
   - If this is NOT the opener AND the candidate's last answer is vague, one-line, generic, or skipped the "how/why" AND you did NOT already ask a follow-up on the previous turn: set "isFollowUp": true and ask 1 targeted follow-up probing their exact contribution, trade-off, edge case, or metric.
   - Otherwise move smoothly to the NEXT main topic/question ("isFollowUp": false) so the interview stays paced.
5. Current state: main questions already asked = ${questionsAsked} of ${totalQuestions}.
   - If this is the opener (0 messages): greet the candidate by first name if known, welcome them warmly to the ${targetRole}${companyName ? ` screening for ${companyName}` : ''}, and ask Question 1.
   - If main questions asked >= ${totalQuestions} and you aren't probing a final vague answer: thank them warmly, summarize in 1 line, and set "shouldConclude": true without asking another question.
6. Return ONLY valid JSON:
{
  "reply": "natural spoken interviewer turn",
  "topic": "2-3 word topic (e.g. Intro & Fit, Project Architecture, SQL & Indexing, Conflict Story)",
  "isFollowUp": false,
  "shouldConclude": false
}`;

  const transcript = messages
    .map((m) => `${m.role === 'interviewer' ? 'INTERVIEWER' : 'CANDIDATE'}${m.isFollowUp ? ' [follow-up]' : ''}: ${m.content}`)
    .join('\n\n');

  const userPrompt = `TARGET ROLE: ${targetRole}${companyName ? ` at ${companyName}` : ''}
JD EXCERPT: ${jdText ? jdText.slice(0, 2800) : 'No JD supplied — focus on target role and resume.'}
CANDIDATE PROFILE / RESUME:
${resumeSummary || 'No saved resume yet — tailor questions gently to the target role.'}

CONVERSATION SO FAR:
${transcript || '(No messages yet — deliver the natural opening greeting + Question 1.)'}

PREVIOUS INTERVIEWER TURN WAS FOLLOW-UP: ${previousFollowUp}
LAST CANDIDATE ANSWER WORD COUNT: ${lastCandidateMsg ? lastCandidateMsg.content.trim().split(/\s+/).length : 0}`;

  const raw = await callGeminiStrictJson<{
    reply?: string;
    topic?: string;
    isFollowUp?: boolean;
    shouldConclude?: boolean;
    instantFeedback?: string;
  }>(systemPrompt, userPrompt, { temperature: 0.55, maxOutputTokens: 650 });

  const reply = String(raw.reply ?? '').trim();
  if (!reply) {
    throw new Error('Interviewer AI returned an empty response. Please try again.');
  }

  const isFollowUp = isFinalSampleFeedback
    ? true
    : Boolean(raw.isFollowUp) && !previousFollowUp && !isOpener;
  const shouldConclude = isFinalSampleFeedback
    ? true
    : Boolean(raw.shouldConclude) || (questionsAsked >= totalQuestions && !isFollowUp);
  const nextQuestionsAsked = shouldConclude
    ? questionsAsked
    : isFollowUp
      ? questionsAsked
      : Math.min(totalQuestions, questionsAsked + 1);

  return {
    reply,
    topic: String(raw.topic ?? 'Interview').trim() || 'Interview',
    isFollowUp,
    nextQuestionsAsked,
    shouldConclude,
    instantFeedback: raw.instantFeedback ? String(raw.instantFeedback).trim() : undefined,
  };
}

export async function evaluateInterviewSession(params: {
  targetRole: string;
  companyName: string;
  roundMode: InterviewRoundMode;
  messages: InterviewTurnMessage[];
  profile: UnifiedMasterProfile;
}): Promise<InterviewScorecard> {
  const { targetRole, companyName, roundMode, messages, profile } = params;

  const transcript = messages
    .map(
      (m) =>
        `${m.role === 'interviewer' ? `INTERVIEWER [${m.topic || 'Q'}]` : 'CANDIDATE'}: ${m.content}`
    )
    .join('\n\n');

  const systemPrompt = `You are a candid, encouraging Senior Hiring Manager evaluating a completed mock interview transcript for an Indian fresher candidate.
Score honestly based strictly on what the candidate actually said (do not inflate scores for short/vague answers; reward concrete specifics, trade-offs, structure, and clarity).
Return ONLY valid JSON:
{
  "overall": 0-100,
  "technicalDepth": 0-100,
  "clarityCommunication": 0-100,
  "starStructure": 0-100,
  "summary": "2 crisp sentences summarizing performance and interview readiness",
  "topStrengths": ["strength 1", "strength 2", "strength 3"],
  "areasToFix": ["area 1", "area 2", "area 3"],
  "questionReviews": [
    {
      "question": "exact interviewer question",
      "topic": "short topic",
      "whatYouSaid": "concise faithful summary/quote of candidate's actual answer",
      "strongerAnswer": "concrete stronger rewrite grounded strictly in the candidate's real profile/answer (no fabricated jobs/metrics)",
      "tip": "1 crisp coaching takeaway"
    }
  ]
}`;

  const userPrompt = `TARGET ROLE: ${targetRole}${companyName ? ` at ${companyName}` : ''}
ROUND MODE: ${roundMode}
CANDIDATE PROFILE:
${summarizeProfileForLlm(profile).slice(0, 3500)}

FULL TRANSCRIPT:
${transcript}`;

  const raw = await callGeminiStrictJson<Partial<InterviewScorecard>>(
    systemPrompt,
    userPrompt,
    { temperature: 0.25, maxOutputTokens: 3200 }
  );

  const clamp = (n: unknown, fallback = 65) => {
    const val = Math.round(Number(n));
    if (!Number.isFinite(val)) return fallback;
    return Math.min(100, Math.max(0, val));
  };

  const reviews: InterviewQuestionReview[] = Array.isArray(raw.questionReviews)
    ? raw.questionReviews
        .map((r) => ({
          question: String(r?.question ?? '').trim(),
          topic: String(r?.topic ?? 'General').trim(),
          whatYouSaid: String(r?.whatYouSaid ?? '').trim(),
          strongerAnswer: String(r?.strongerAnswer ?? '').trim(),
          tip: String(r?.tip ?? '').trim(),
        }))
        .filter((r) => r.question && r.strongerAnswer)
    : [];

  return {
    overall: clamp(raw.overall, 62),
    technicalDepth: clamp(raw.technicalDepth, 60),
    clarityCommunication: clamp(raw.clarityCommunication, 64),
    starStructure: clamp(raw.starStructure, 58),
    summary:
      String(raw.summary ?? '').trim() ||
      'Evaluation completed based on your mock interview responses.',
    topStrengths: Array.isArray(raw.topStrengths)
      ? raw.topStrengths.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [],
    areasToFix: Array.isArray(raw.areasToFix)
      ? raw.areasToFix.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [],
    questionReviews: reviews,
    generatedAt: new Date().toISOString(),
  };
}
