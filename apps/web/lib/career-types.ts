import {
  EMPTY_MASTER_PROFILE,
  type ApplicationRecord,
  type MasterProfile,
} from '@fresher-ats/shared';

export type UnifiedBasics = MasterProfile['basics'] & {
  experienceLevel?: string;
  selfIntro?: string;
  masterResumeText?: string;
  resumeUpdatedAt?: string;
};

export interface UnifiedMasterProfile extends Omit<MasterProfile, 'basics'> {
  basics: UnifiedBasics;
}

export interface ExtendedApplicationRecord extends ApplicationRecord {
  applied_date?: string | null;
  follow_up_date?: string | null;
  notes?: string | null;
  company_domain?: string | null;
}

export interface OutreachResult {
  alumniDm: string;
  employeeDm: string;
  emailSubject: string;
  emailBody: string;
  extractedEmails: string[];
  suggestedEmails: string[];
  companyDomain: string;
  linkedinAlumniUrl: string;
  linkedinEmployeeUrl: string;
  linkedinRecruiterUrl: string;
  generatedAt: string;
}

export interface ProjectUpgradeResult {
  bullets: string[];
  keywordsHighlighted: string[];
  metricTip: string;
}

export interface LinkedInOptimizeResult {
  scoreBefore: number;
  scoreAfter: number;
  scoreBeforeReason: string;
  scoreAfterReason: string;
  optimizedHeadline: string;
  rewrittenAbout: string;
  missingKeywords: string[];
  quickWins: string[];
  extractedChars?: number;
}

export type InterviewRoundMode =
  | 'full_mix'
  | 'project_deep_dive'
  | 'technical'
  | 'hr_behavioral';

export type InterviewDifficulty = 'basic' | 'medium' | 'hard';

export const DIFFICULTY_META: Record<
  InterviewDifficulty,
  { label: string; description: string; badgeClass: string }
> = {
  basic: {
    label: 'Basic',
    description:
      'Warm fresher screening covering fundamentals, intro, straightforward project walkthrough, and gentle clarifying follow-ups.',
    badgeClass: 'border-[#34D399]/45 bg-[#064E3B]/45 text-[#6EE7B7]',
  },
  medium: {
    label: 'Medium',
    description:
      'Realistic product-company interview balancing coding/domain scenarios, resume trade-offs, and pointed follow-ups on shallow answers.',
    badgeClass: 'border-[#22D3EE]/45 bg-[#06B6D4]/20 text-[#67E8F9]',
  },
  hard: {
    label: 'Hard',
    description:
      'High-bar technical grilling challenging assumptions, edge cases, scalability, debugging, and design with multi-layered probes.',
    badgeClass: 'border-[#F43F5E]/45 bg-[#4C0519]/50 text-[#FDA4AF]',
  },
};

export const ROUND_MODE_META: Record<
  InterviewRoundMode,
  { label: string; shortLabel: string; description: string }
> = {
  full_mix: {
    label: 'Full Mix',
    shortLabel: 'Full Mix',
    description: 'Intro → Project Deep-Dive → Technical → Behavioral adaptive screening flow.',
  },
  project_deep_dive: {
    label: 'Resume & Project Deep-Dive',
    shortLabel: 'Projects',
    description: 'Probes architecture choices, trade-offs, debugging, and ownership.',
  },
  technical: {
    label: 'Role Technical',
    shortLabel: 'Technical',
    description: 'Core fundamentals, practical problem solving, and JD stack scenarios.',
  },
  hr_behavioral: {
    label: 'HR / Behavioral',
    shortLabel: 'HR & Fit',
    description: 'STAR stories, communication clarity, expectations, and team fit.',
  },
};

export interface InterviewTurnMessage {
  role: 'interviewer' | 'candidate';
  content: string;
  questionNumber?: number;
  isFollowUp?: boolean;
  topic?: string;
  feedback?: string;
  timestamp: string;
}

export interface InterviewQuestionReview {
  question: string;
  topic: string;
  whatYouSaid: string;
  strongerAnswer: string;
  tip: string;
}

export interface InterviewScorecard {
  overall: number;
  technicalDepth: number;
  clarityCommunication: number;
  starStructure: number;
  summary: string;
  topStrengths: string[];
  areasToFix: string[];
  questionReviews: InterviewQuestionReview[];
  generatedAt: string;
}

export type ProctoringEventType =
  | 'tab_switch'
  | 'fullscreen_exit'
  | 'paste_attempt'
  | 'copy_attempt'
  | 'devtools_attempt'
  | 'face_missing'
  | 'multi_face'
  | 'look_away';

export type IntegrityStatus =
  | 'Verified Clean'
  | 'Minor Warnings'
  | 'Integrity Compromised';

export interface ProctoringEvent {
  type: ProctoringEventType;
  label: string;
  penalty: number;
  timestamp: string;
}

export interface ProctoringReport {
  integrity_score: number;
  integrity_status: IntegrityStatus;
  tab_switches: number;
  fullscreen_exits: number;
  paste_attempts: number;
  look_away_events: number;
  face_missing_events: number;
  multi_face_events: number;
  vision_mode: 'mediapipe' | 'browser_face_detector' | 'hardware_only';
  events: ProctoringEvent[];
  evaluated_at: string;
}

export const PROCTORING_PENALTIES: Record<ProctoringEventType, number> = {
  tab_switch: 15,
  fullscreen_exit: 15,
  paste_attempt: 15,
  copy_attempt: 5,
  devtools_attempt: 10,
  face_missing: 10,
  multi_face: 20,
  look_away: 10,
};

export function computeIntegrityStatus(score: number): IntegrityStatus {
  if (score >= 85) return 'Verified Clean';
  if (score >= 60) return 'Minor Warnings';
  return 'Integrity Compromised';
}

export function buildProctoringReport(
  events: ProctoringEvent[],
  visionMode: ProctoringReport['vision_mode'] = 'hardware_only'
): ProctoringReport {
  const safeEvents = events.slice(-100);
  let score = 100;
  let tab_switches = 0;
  let fullscreen_exits = 0;
  let paste_attempts = 0;
  let look_away_events = 0;
  let face_missing_events = 0;
  let multi_face_events = 0;

  for (const ev of safeEvents) {
    const p = Number.isFinite(ev.penalty) ? Math.max(0, Math.min(30, ev.penalty)) : 0;
    score -= p;
    if (ev.type === 'tab_switch') tab_switches += 1;
    else if (ev.type === 'fullscreen_exit') fullscreen_exits += 1;
    else if (ev.type === 'paste_attempt') paste_attempts += 1;
    else if (ev.type === 'look_away') look_away_events += 1;
    else if (ev.type === 'face_missing') face_missing_events += 1;
    else if (ev.type === 'multi_face') multi_face_events += 1;
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  return {
    integrity_score: clamped,
    integrity_status: computeIntegrityStatus(clamped),
    tab_switches,
    fullscreen_exits,
    paste_attempts,
    look_away_events,
    face_missing_events,
    multi_face_events,
    vision_mode: visionMode,
    events: safeEvents,
    evaluated_at: new Date().toISOString(),
  };
}

export interface InterviewSessionRecord {
  id: string;
  user_id: string;
  job_id: string | null;
  company_name: string;
  target_role: string;
  jd_text: string;
  round_mode: InterviewRoundMode;
  difficulty?: InterviewDifficulty;
  total_questions: number;
  questions_asked: number;
  is_sample: boolean;
  status: 'in_progress' | 'completed';
  messages: InterviewTurnMessage[];
  scorecard: InterviewScorecard | null;
  overall_score: number | null;
  proctoring_report?: ProctoringReport | null;
  created_at: string;
  updated_at: string;
}

export type PartialUnifiedMasterProfile = Omit<
  Partial<UnifiedMasterProfile>,
  'basics' | 'skills' | 'autofillDefaults'
> & {
  basics?: Partial<UnifiedBasics>;
  skills?: Partial<UnifiedMasterProfile['skills']>;
  autofillDefaults?: Partial<UnifiedMasterProfile['autofillDefaults']>;
};

export function normalizeUnifiedProfile(raw?: PartialUnifiedMasterProfile | null): UnifiedMasterProfile {
  const src = raw ?? {};
  const basics: Partial<UnifiedBasics> = src.basics ?? {};
  return {
    ...EMPTY_MASTER_PROFILE,
    ...src,
    basics: {
      ...EMPTY_MASTER_PROFILE.basics,
      ...basics,
      experienceLevel: basics.experienceLevel || 'Fresher / 0-1 Yr',
      selfIntro: basics.selfIntro || '',
      masterResumeText: basics.masterResumeText || '',
      resumeUpdatedAt: basics.resumeUpdatedAt || '',
    },
    education: Array.isArray(src.education) ? src.education : [],
    experience: Array.isArray(src.experience) ? src.experience : [],
    projects: Array.isArray(src.projects) ? src.projects : [],
    skills: {
      languages: Array.isArray(src.skills?.languages) ? src.skills.languages : [],
      frameworks: Array.isArray(src.skills?.frameworks) ? src.skills.frameworks : [],
      tools: Array.isArray(src.skills?.tools) ? src.skills.tools : [],
    },
    certifications: Array.isArray(src.certifications) ? src.certifications : [],
    autofillDefaults: {
      ...EMPTY_MASTER_PROFILE.autofillDefaults,
      ...(src.autofillDefaults ?? {}),
    },
  };
}

export function getAllProfileSkills(profile: UnifiedMasterProfile): string[] {
  return Array.from(
    new Set([
      ...(profile.skills?.languages ?? []),
      ...(profile.skills?.frameworks ?? []),
      ...(profile.skills?.tools ?? []),
    ].map((s) => s.trim()).filter(Boolean))
  );
}

export function summarizeProfileForLlm(profile: UnifiedMasterProfile): string {
  const edu = profile.education?.[0];
  const skills = getAllProfileSkills(profile);
  const parts: string[] = [];
  if (profile.basics.fullName) parts.push(`Name: ${profile.basics.fullName}`);
  if (profile.basics.location) parts.push(`Location: ${profile.basics.location}`);
  if (profile.basics.targetRole) parts.push(`Target Role: ${profile.basics.targetRole}`);
  parts.push(`Experience Level: ${profile.basics.experienceLevel || 'Fresher / 0-1 Yr'}`);
  if (edu) {
    parts.push(
      `Education: ${[edu.degree, edu.institution, edu.endYear ? `Class of ${edu.endYear}` : '', edu.score].filter(Boolean).join(', ')}`
    );
  }
  if (skills.length) parts.push(`Skills: ${skills.join(', ')}`);
  if (profile.basics.linkedin) parts.push(`LinkedIn: ${profile.basics.linkedin}`);
  if (profile.basics.github) parts.push(`GitHub: ${profile.basics.github}`);
  if (profile.basics.portfolio) parts.push(`Portfolio: ${profile.basics.portfolio}`);
  if (profile.basics.selfIntro) parts.push(`Self-Intro: ${profile.basics.selfIntro}`);
  if (profile.experience?.length) {
    parts.push(
      `Experience:\n${profile.experience
        .slice(0, 3)
        .map((e) => `- ${e.role} at ${e.company} (${e.duration}): ${e.bullets.slice(0, 3).join(' ')}`)
        .join('\n')}`
    );
  }
  if (profile.projects?.length) {
    parts.push(
      `Projects:\n${profile.projects
        .slice(0, 4)
        .map((p) => `- ${p.name} [${p.techStack.join(', ')}]${p.link ? ` (${p.link})` : ''}: ${p.bullets.slice(0, 3).join(' ')}`)
        .join('\n')}`
    );
  }
  if (profile.basics.masterResumeText) {
    parts.push(`Master Resume Text (excerpt):\n${profile.basics.masterResumeText.slice(0, 3500)}`);
  }
  return parts.join('\n');
}

export function extractDomainFromApplyUrl(applyUrl: string, companyName: string): string {
  const knownAtsHosts = [
    'greenhouse.io', 'lever.co', 'ashbyhq.com', 'smartrecruiters.com',
    'workable.com', 'recruitee.com', 'myworkdayjobs.com', 'linkedin.com',
  ];
  try {
    const parsed = new URL(applyUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const isGenericAts = knownAtsHosts.some((h) => host === h || host.endsWith(`.${h}`));
    if (!isGenericAts) {
      return host;
    }
  } catch {
    // Fall back to sanitized company slug
  }
  const slug = companyName
    .toLowerCase()
    .replace(/\b(inc|ltd|pvt|llc|india|technologies|technology|corp|corporation|global|group|software|solutions)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
  return slug ? `${slug}.com` : 'company.com';
}

export function extractEmailsFromText(text: string): string[] {
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  const filtered = matches
    .map((m) => m.trim().toLowerCase())
    .filter((m) => !/(example\.com|sentry\.io|no-?reply|donotreply|privacy|legal|support@greenhouse|support@lever)/i.test(m));
  return Array.from(new Set(filtered)).slice(0, 4);
}
