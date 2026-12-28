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

export interface AtsScoreBreakdown {
  keywordMatch: number;
  impactAndVerbs: number;
  atsFormatting: number;
  roleAlignment: number;
}

export interface TailoredResume {
  targetRoleTitle?: string;
  atsScoreBefore: number;
  atsScoreAfter: number;
  atsBreakdownBefore?: AtsScoreBreakdown;
  atsBreakdownAfter?: AtsScoreBreakdown;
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

export const FREE_TRIAL_DAYS = 14;
export const FREE_TRIAL_RESUME_LIMIT = 3;
export const FREE_TRIAL_AUTO_APPLY_LIMIT = 3;
export const FREE_TRIAL_QA_LIMIT = 3;

export const OFFER_BANNER_TEXT =
  'Placement Season Offer — 50% OFF All Plans (Limited 30-Day Window)';
export const TRIAL_SUBLINE_TEXT =
  'Every account starts with a 14-Day Free Trial (includes 3 AI Tailored Resumes & 3 Auto-Applies). Lock in 50% OFF before your trial ends.';

export type ActivePaidPlanId = 'starter' | 'pro_apply' | 'placement_complete';
export type LegacyPaidPlanId = 'pro' | 'apply_pass' | 'placement_season';
export type PlanType = 'free' | ActivePaidPlanId | LegacyPaidPlanId;

export interface PlanDefinition {
  id: ActivePaidPlanId | LegacyPaidPlanId;
  name: string;
  regularPriceInr: number;
  priceInr: number;
  amountPaise: number;
  discountBadge?: string;
  billingLabel: string;
  durationDays: number;
  highlight?: string;
  description: string;
  features: string[];
  unlocksPrepKit: boolean;
  resumeLimit: number | null;
  autoApplyLimit: number | null;
}

/**
 * Active 3-tier paid pricing catalog shown across /pricing, upgrade modals, and Razorpay order creation.
 * Zero ₹0 free card — every new account starts with a server-enforced 14-Day Free Trial.
 */
export const PLAN_CATALOG: PlanDefinition[] = [
  {
    id: 'starter',
    name: 'Starter Pack',
    regularPriceInr: 199,
    priceInr: 99,
    amountPaise: 9900,
    discountBadge: '50% OFF',
    billingLabel: 'one-time (30 days)',
    durationDays: 30,
    description: 'Targeted off-campus applying with verified Direct-ATS links.',
    features: [
      '10 AI Tailored Resumes',
      '25 Auto-Applies',
      'Verified Direct-ATS Job Board',
    ],
    unlocksPrepKit: false,
    resumeLimit: 10,
    autoApplyLimit: 25,
  },
  {
    id: 'pro_apply',
    name: 'Pro Apply',
    regularPriceInr: 599,
    priceInr: 299,
    amountPaise: 29900,
    discountBadge: '50% OFF',
    billingLabel: 'one-time (3 months)',
    durationDays: 90,
    highlight: 'Most Popular',
    description: 'Unlimited applying across the entire placement season. Zero auto-debit.',
    features: [
      'Unlimited AI Tailored Resumes',
      'Unlimited 1-Click Auto-Applies',
      'Application Tracker',
    ],
    unlocksPrepKit: false,
    resumeLimit: null,
    autoApplyLimit: null,
  },
  {
    id: 'placement_complete',
    name: 'Placement Complete',
    regularPriceInr: 1199,
    priceInr: 599,
    amountPaise: 59900,
    discountBadge: '50% OFF',
    billingLabel: 'one-time (3 months)',
    durationDays: 90,
    description: 'Apply faster and defend your resume in every interview round.',
    features: [
      'Everything in Pro Apply',
      'Full 5-Tab AI Interview Prep Kit',
      'Unlimited +5 More Questions Live Drill',
      'Personalized Referral DMs',
    ],
    unlocksPrepKit: true,
    resumeLimit: null,
    autoApplyLimit: null,
  },
];

/**
 * Backward-compatibility catalog for legacy paid slugs already stored in profiles.plan
 * or in-flight Razorpay payment rows. Never exposed for new order creation.
 */
export const LEGACY_PLAN_CATALOG: Record<LegacyPaidPlanId, PlanDefinition> = {
  pro: {
    id: 'pro',
    name: 'Pro (Legacy)',
    regularPriceInr: 299,
    priceInr: 149,
    amountPaise: 14900,
    billingLabel: 'legacy active plan',
    durationDays: 30,
    description: 'Legacy paid access preserved cleanly.',
    features: ['Unlimited AI Tailored Resumes', 'Unlimited 1-Click Auto-Applies'],
    unlocksPrepKit: false,
    resumeLimit: null,
    autoApplyLimit: null,
  },
  apply_pass: {
    id: 'apply_pass',
    name: 'Apply Pass',
    regularPriceInr: 299,
    priceInr: 149,
    amountPaise: 14900,
    billingLabel: 'legacy monthly plan',
    durationDays: 30,
    description: 'Legacy paid access preserved cleanly.',
    features: ['Unlimited AI Tailored Resumes', 'Unlimited 1-Click Auto-Applies'],
    unlocksPrepKit: false,
    resumeLimit: null,
    autoApplyLimit: null,
  },
  placement_season: {
    id: 'placement_season',
    name: 'Placement Season',
    regularPriceInr: 799,
    priceInr: 399,
    amountPaise: 39900,
    billingLabel: 'legacy 3-month plan',
    durationDays: 90,
    description: 'Legacy paid access preserved cleanly.',
    features: ['Unlimited AI Tailored Resumes', 'Unlimited 1-Click Auto-Applies'],
    unlocksPrepKit: false,
    resumeLimit: null,
    autoApplyLimit: null,
  },
};

export function getPlanDefinition(plan?: string | null): PlanDefinition | null {
  if (!plan || plan === 'free') return null;
  const active = PLAN_CATALOG.find((p) => p.id === plan);
  if (active) return active;
  if (plan in LEGACY_PLAN_CATALOG) {
    return LEGACY_PLAN_CATALOG[plan as LegacyPaidPlanId];
  }
  return null;
}

export function getPlanDisplayName(plan?: string | null): string {
  const def = getPlanDefinition(plan);
  return def ? def.name : 'Free Trial';
}

export function isPaidPlan(plan?: string | null, expiresAt?: string | null): boolean {
  if (!plan || plan === 'free') return false;
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() > Date.now();
}

export function canAccessInterviewPrep(plan?: string | null, expiresAt?: string | null): boolean {
  if (!isPaidPlan(plan, expiresAt)) return false;
  return plan === 'placement_complete';
}

export interface TrialStatus {
  isPaid: boolean;
  planId: PlanType;
  trialStartedAt: string;
  trialEndsAt: string;
  daysLeft: number;
  isExpired: boolean;
  resumesUsed: number;
  resumeLimit: number | null;
  autoAppliesUsed: number;
  autoApplyLimit: number | null;
  resumesExhausted: boolean;
  autoAppliesExhausted: boolean;
  isEnded: boolean;
}

export function computeTrialStatus(params: {
  createdAt?: string | null;
  plan?: string | null;
  planExpiresAt?: string | null;
  resumesUsed: number;
  autoAppliesUsed: number;
  bonusResumeCredits?: number;
  nowMs?: number;
}): TrialStatus {
  const nowMs = params.nowMs ?? Date.now();
  const planId = (params.plan || 'free') as PlanType;
  const paid = isPaidPlan(planId, params.planExpiresAt);
  const planDef = paid ? getPlanDefinition(planId) : null;

  const parsedStart = params.createdAt ? new Date(params.createdAt).getTime() : nowMs;
  const startMs = Number.isFinite(parsedStart) ? parsedStart : nowMs;
  const endsMs = startMs + FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000;
  const daysLeft = paid ? 0 : Math.max(0, Math.ceil((endsMs - nowMs) / (24 * 60 * 60 * 1000)));
  const isExpired = !paid && daysLeft <= 0;

  const bonus = Math.max(0, params.bonusResumeCredits ?? 0);
  const resumeLimit = paid
    ? (planDef?.resumeLimit ?? null)
    : FREE_TRIAL_RESUME_LIMIT + bonus;
  const autoApplyLimit = paid
    ? (planDef?.autoApplyLimit ?? null)
    : FREE_TRIAL_AUTO_APPLY_LIMIT;

  const resumesUsed = Math.max(0, params.resumesUsed);
  const autoAppliesUsed = Math.max(0, params.autoAppliesUsed);
  const resumesExhausted = resumeLimit !== null && resumesUsed >= resumeLimit;
  const autoAppliesExhausted = autoApplyLimit !== null && autoAppliesUsed >= autoApplyLimit;
  const isEnded = !paid && (isExpired || resumesExhausted || autoAppliesExhausted);

  return {
    isPaid: paid,
    planId,
    trialStartedAt: new Date(startMs).toISOString(),
    trialEndsAt: new Date(endsMs).toISOString(),
    daysLeft,
    isExpired,
    resumesUsed,
    resumeLimit,
    autoAppliesUsed,
    autoApplyLimit,
    resumesExhausted,
    autoAppliesExhausted,
    isEnded,
  };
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
  referral_bonus_awarded?: boolean;
  total_referrals?: number;
  created_at?: string;
  updated_at: string;
}

export interface RollingOfferWindow {
  daysLeft: number;
  hoursLeft: number;
  minutesLeft: number;
  windowEndIso: string;
}

/**
 * Computes a rolling 30-day evergreen offer cycle anchored to a fixed UTC epoch.
 * Always resets seamlessly so the offer window never appears expired.
 */
export function getRollingOfferWindow(nowMs: number = Date.now()): RollingOfferWindow {
  const EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
  const CYCLE_MS = 30 * 24 * 60 * 60 * 1000;
  const elapsed = ((nowMs - EPOCH_MS) % CYCLE_MS + CYCLE_MS) % CYCLE_MS;
  const remainingMs = CYCLE_MS - elapsed;
  const effectiveRemaining = remainingMs > 60_000 ? remainingMs : CYCLE_MS;
  const daysLeft = Math.floor(effectiveRemaining / (24 * 60 * 60 * 1000));
  const hoursLeft = Math.floor(
    (effectiveRemaining % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000)
  );
  const minutesLeft = Math.floor((effectiveRemaining % (60 * 60 * 1000)) / (60 * 1000));
  return {
    daysLeft: Math.max(1, daysLeft),
    hoursLeft,
    minutesLeft,
    windowEndIso: new Date(nowMs + effectiveRemaining).toISOString(),
  };
}

export interface StudentReview {
  id: string;
  user_id?: string | null;
  display_name: string;
  role_tag: string;
  rating: number;
  comment: string;
  created_label: string;
  is_approved?: boolean;
  created_at: string;
}

export interface AtsScoreResult {
  score: number;
  matchedKeywords: string[];
  missingSkills: string[];
  jdKeywords: string[];
  breakdown?: AtsScoreBreakdown;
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
