export interface MasterProfile {
  basics: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
    targetRole?: string;
  };
  education: Array<{
    degree: string;
    institution: string;
    startYear: string;
    endYear: string;
    score: string;
  }>;
  experience: Array<{
    company: string;
    role: string;
    location: string;
    duration: string;
    bullets: string[];
  }>;
  projects: Array<{
    name: string;
    techStack: string[];
    link?: string;
    bullets: string[];
  }>;
  skills: {
    languages: string[];
    frameworks: string[];
    tools: string[];
  };
  certifications: Array<{
    name: string;
    issuer: string;
    year: string;
    focus?: string;
  }>;
  autofillDefaults: {
    noticePeriod: string;
    currentCtc: string;
    expectedCtc: string;
    willingToRelocate: boolean;
    workAuthorizationIndia: boolean;
  };
}

export interface TailoredResume {
  targetRoleTitle?: string;
  atsScoreBefore: number;
  atsScoreAfter: number;
  matchedKeywords: string[];
  missingSkills: string[];
  summary: string;
  selectedExperience: MasterProfile['experience'];
  selectedProjects: MasterProfile['projects'];
  prioritizedSkills: MasterProfile['skills'];
  coldEmailDraft: string;
}

export interface AtsReadinessCheckItem {
  id:
    | 'vector_layout'
    | 'one_page_fit'
    | 'target_role'
    | 'summary_length'
    | 'keyword_match'
    | 'quantified_impact';
  label: string;
  status: 'pass' | 'warn';
  detail: string;
  metric?: string;
}

export interface AtsReadinessReport {
  overallPassCount: number;
  totalChecks: number;
  estimatedFillPercent: number;
  layoutTier: number;
  truncatedDetected: boolean;
  quantifiedBullets: number;
  totalBullets: number;
  summaryChars: number;
  checks: AtsReadinessCheckItem[];
}

export const ATS_PLATFORMS = [
  'greenhouse',
  'lever',
  'ashby',
  'smartrecruiters',
  'workable',
  'recruitee',
  'workday',
] as const;

export type AtsType = (typeof ATS_PLATFORMS)[number];

export const ATS_DISPLAY_META: Record<
  AtsType,
  { label: string; color: string; bg: string; border: string }
> = {
  greenhouse: {
    label: 'Greenhouse',
    color: '#A78BFA',
    bg: 'rgba(167,139,250,0.15)',
    border: 'rgba(167,139,250,0.32)',
  },
  lever: {
    label: 'Lever',
    color: '#22D3EE',
    bg: 'rgba(34,211,238,0.15)',
    border: 'rgba(34,211,238,0.32)',
  },
  ashby: {
    label: 'Ashby',
    color: '#67E8F9',
    bg: 'rgba(103,232,249,0.14)',
    border: 'rgba(103,232,249,0.32)',
  },
  smartrecruiters: {
    label: 'SmartRecruiters',
    color: '#F472B6',
    bg: 'rgba(244,114,182,0.14)',
    border: 'rgba(244,114,182,0.32)',
  },
  workable: {
    label: 'Workable',
    color: '#818CF8',
    bg: 'rgba(129,140,248,0.15)',
    border: 'rgba(129,140,248,0.32)',
  },
  recruitee: {
    label: 'Recruitee',
    color: '#34D399',
    bg: 'rgba(52,211,153,0.14)',
    border: 'rgba(52,211,153,0.30)',
  },
  workday: {
    label: 'Workday',
    color: '#60A5FA',
    bg: 'rgba(96,165,250,0.15)',
    border: 'rgba(96,165,250,0.32)',
  },
};

export const ROLE_CATEGORIES = [
  'Software Engineering',
  'Data & Analytics',
  'AI & ML',
  'Product & Design',
  'DevOps & Cloud',
  'Sales & Business',
  'Marketing & Growth',
  'Finance & Legal',
  'HR & Operations',
  'General Fresher',
] as const;

export type RoleCategory = (typeof ROLE_CATEGORIES)[number];

/**
 * Lightweight list projection (excludes jd_text to protect Supabase free 5 GB egress).
 */
export interface JobListItem {
  id: string;
  ats_type: AtsType;
  company_name: string;
  title: string;
  role_category: string;
  location: string;
  is_remote: boolean;
  apply_url: string;
  extracted_skills: string[];
  is_true_fresher: boolean;
  trap_reason: string | null;
  posted_at: string | null;
  last_seen_at: string;
}

export interface Job extends JobListItem {
  external_id: string;
  jd_text: string;
  is_active: boolean;
  created_at: string;
}

export type PlanType =
  | 'free'
  | 'pro'
  | 'apply_pass'
  | 'placement_season'
  | 'placement_complete';

export interface PlanDefinition {
  id: 'free' | 'apply_pass' | 'placement_season' | 'placement_complete';
  name: string;
  priceInr: number;
  amountPaise: number;
  billingLabel: string;
  durationDays: number | null;
  highlight?: string;
  description: string;
  features: string[];
  unlocksPrepKit: boolean;
}

export const PLAN_CATALOG: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Free Starter',
    priceInr: 0,
    amountPaise: 0,
    billingLabel: 'forever',
    durationDays: null,
    description: 'Start applying direct to verified fresher roles right away.',
    features: [
      'Unlimited verified Direct-ATS job board',
      'Automatic 2+ yr trap & bond scam filter',
      '3 lifetime free AI tailored resumes',
      '3 trial Q&A drafts & Chrome Extension autofill',
      'Give 3, Get 3 referral bonus credits',
    ],
    unlocksPrepKit: false,
  },
  {
    id: 'apply_pass',
    name: 'Apply Pass',
    priceInr: 149,
    amountPaise: 14900,
    billingLabel: '/ month',
    durationDays: 30,
    description: 'For active monthly off-campus application sprints.',
    features: [
      'Unlimited zero-hallucination AI resumes',
      'Full 7-ATS Chrome Extension autofill',
      'Grounded Q&A textarea helper',
      'Resume Vault & 1-click PDF re-download',
      'Cold email & referral DM generator',
    ],
    unlocksPrepKit: false,
  },
  {
    id: 'placement_season',
    name: 'Placement Season Pass',
    priceInr: 399,
    amountPaise: 39900,
    billingLabel: 'one-time (3 months)',
    durationDays: 90,
    highlight: 'Most Popular',
    description: '90 days of unlimited applying with zero auto-debit.',
    features: [
      'Everything in Apply Pass for 90 days',
      'Save ₹48 vs. 3× monthly billing',
      'One-time payment — zero auto-debit',
      '24h fresh-role filter & 2+ yr trap alerts',
      'Full Resume Vault & cold email drafts',
    ],
    unlocksPrepKit: false,
  },
  {
    id: 'placement_complete',
    name: 'Placement Complete',
    priceInr: 599,
    amountPaise: 59900,
    billingLabel: 'one-time (3 months)',
    durationDays: 90,
    highlight: 'Best Value',
    description: 'Apply faster and defend your resume in every interview.',
    features: [
      'Everything in Placement Season Pass',
      'Role Interview Prep Kit in /applications',
      'JD-specific Project Grill Questions',
      'Missing-Skill Interview Defense scripts',
      'Personalized 60-second Intro Pitch',
    ],
    unlocksPrepKit: true,
  },
];

export function isPaidPlan(plan?: string | null, expiresAt?: string | null): boolean {
  if (!plan || plan === 'free') return false;
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() > Date.now();
}

export function canAccessInterviewPrep(plan?: string | null, expiresAt?: string | null): boolean {
  if (!isPaidPlan(plan, expiresAt)) return false;
  return plan === 'placement_complete';
}

export interface InterviewQuestionItem {
  question: string;
  difficulty?: 'Core' | 'Tricky' | 'Scenario';
  whatInterviewerTests: string;
  modelAnswer: string;
}

export interface InterviewIntroPitch {
  hook: string;
  realResumeProof: string;
  whyThisRole: string;
  spokenScript: string;
  deliveryTips: string[];
}

export interface InterviewPrepKit {
  // Structured v2 Indian Fresher Interviewer Playbook fields
  introPitch?: InterviewIntroPitch;
  projectGrill?: InterviewQuestionItem[];
  roleScenarioQuestions?: InterviewQuestionItem[];
  hrBehavioral?: InterviewQuestionItem[];
  questionsToAsk?: string[];
  roleCategory?: string;
  // Backward-compatible v1 fields
  projectGrillQuestions: Array<{ question: string; howToAnswer: string }>;
  missingSkillDefense: Array<{ skill: string; defenseScript: string }>;
  sixtySecondPitch: string;
  referralDm: string;
  generatedAt: string;
}

export type ApplicationStatus =
  | 'saved'
  | 'applied'
  | 'assessment'
  | 'interview'
  | 'rejected'
  | 'offer';

export interface ApplicationRecord {
  id: string;
  user_id: string;
  job_id: string | null;
  company_name: string;
  job_title: string;
  apply_url: string;
  tailored_resume: TailoredResume;
  ats_score_before: number | null;
  ats_score_after: number | null;
  status: ApplicationStatus;
  cold_email_draft?: string | null;
  interview_prep?: InterviewPrepKit | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileRecord {
  user_id: string;
  full_name: string | null;
  email: string | null;
  master_profile: MasterProfile;
  plan: PlanType;
  plan_expires_at: string | null;
  free_credits_remaining: number;
  referral_code?: string | null;
  total_referrals?: number;
  updated_at: string;
}

export interface AtsScoreResult {
  score: number;
  matchedKeywords: string[];
  missingSkills: string[];
  jdKeywords: string[];
}

export const EMPTY_MASTER_PROFILE: MasterProfile = {
  basics: {
    fullName: '',
    email: '',
    phone: '',
    location: '',
    linkedin: '',
    github: '',
    portfolio: '',
    targetRole: 'Software Engineer',
  },
  education: [],
  experience: [],
  projects: [],
  skills: {
    languages: [],
    frameworks: [],
    tools: [],
  },
  certifications: [],
  autofillDefaults: {
    noticePeriod: 'Immediate / 0 Days',
    currentCtc: '0 LPA (Fresher)',
    expectedCtc: '6 - 12 LPA',
    willingToRelocate: true,
    workAuthorizationIndia: true,
  },
};

export const ZERO_HALLUCINATION_TAILOR_SYSTEM_PROMPT = `You are an ATS Resume Alignment Engine for Indian college freshers.
STRICT RULES:
1. NEVER invent, add, or fabricate any skill, tool, language, company, metric, or project not explicitly present in MasterProfile.
2. Select ONLY the 2 or 3 most relevant projects from MasterProfile that match the Job Description.
3. Rewrite existing bullet points using strong action verbs and exact JD phrasing ONLY where the candidate genuinely performed that work.
4. ZERO truncation: every bullet MUST be a COMPLETE grammatical sentence of 12-22 words ending with a period. Never cut words or leave trailing fragments.
5. Summary MUST be 260-340 characters (2-3 complete sentences ending cleanly with periods) tailored specifically to the target role title.
6. Set targetRoleTitle to the clean, concise target JD role title (e.g., "Software Engineer Intern" or "Data Analyst").
7. List every required JD skill absent from MasterProfile inside missingSkills.
8. Return ONLY valid JSON matching the exact TailoredResume interface.`;
