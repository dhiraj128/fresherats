import { NextResponse } from 'next/server';
import {
  getAllProfileSkills,
  normalizeUnifiedProfile,
  type InterviewSessionRecord,
  type ProctoringReport,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
import { hasProOrComplete } from '@/lib/plan-gates';
import { createSupabasePublicClient, resolveAuthContext } from '@/lib/supabase-server';
import { loadUserEntitlements } from '@/lib/trial';

const SKILL_DICTIONARY: Array<{ label: string; patterns: RegExp[] }> = [
  { label: 'Python', patterns: [/\bpython\b/i] },
  { label: 'JavaScript', patterns: [/\bjavascript\b/i, /\bjs\b/i] },
  { label: 'TypeScript', patterns: [/\btypescript\b/i] },
  { label: 'Java', patterns: [/\bjava\b(?!script)/i] },
  { label: 'C++', patterns: [/\bc\+\+\b/i, /\bcpp\b/i] },
  { label: 'SQL', patterns: [/\bsql\b/i] },
  { label: 'React', patterns: [/\breact(?:\.js)?\b/i] },
  { label: 'Next.js', patterns: [/\bnext\.?js\b/i] },
  { label: 'Node.js', patterns: [/\bnode\.?js\b/i] },
  { label: 'Express', patterns: [/\bexpress(?:\.js)?\b/i] },
  { label: 'PostgreSQL', patterns: [/\bpostgres(?:ql)?\b/i] },
  { label: 'MySQL', patterns: [/\bmysql\b/i] },
  { label: 'MongoDB', patterns: [/\bmongodb\b/i, /\bmongo\b/i] },
  { label: 'Redis', patterns: [/\bredis\b/i] },
  { label: 'Docker', patterns: [/\bdocker\b/i] },
  { label: 'Kubernetes', patterns: [/\bkubernetes\b/i, /\bk8s\b/i] },
  { label: 'AWS', patterns: [/\baws\b/i, /\bamazon web services\b/i] },
  { label: 'Azure', patterns: [/\bazure\b/i] },
  { label: 'GCP', patterns: [/\bgcp\b/i, /\bgoogle cloud\b/i] },
  { label: 'Git', patterns: [/\bgit\b/i, /\bgithub\b/i] },
  { label: 'CI/CD', patterns: [/\bci\/cd\b/i, /\bgithub actions\b/i, /\bjenkins\b/i] },
  { label: 'REST APIs', patterns: [/\brest(?:ful)?\s*api/i] },
  { label: 'GraphQL', patterns: [/\bgraphql\b/i] },
  { label: 'System Design', patterns: [/\bsystem design\b/i, /\bscalable\b/i] },
  { label: 'DSA', patterns: [/\bdata structures\b/i, /\balgorithms\b/i, /\bdsa\b/i] },
  { label: 'Linux', patterns: [/\blinux\b/i, /\bunix\b/i] },
  { label: 'Kafka', patterns: [/\bkafka\b/i] },
  { label: 'Microservices', patterns: [/\bmicroservices\b/i] },
  { label: 'FastAPI', patterns: [/\bfastapi\b/i] },
  { label: 'Django', patterns: [/\bdjango\b/i] },
  { label: 'Spring Boot', patterns: [/\bspring boot\b/i] },
  { label: 'Go', patterns: [/\bgolang\b/i] },
  { label: 'Testing', patterns: [/\bunit test/i, /\bautomated test/i, /\bqa\b/i, /\bjest\b/i] },
  { label: 'Playwright', patterns: [/\bplaywright\b/i] },
  { label: 'Selenium', patterns: [/\bselenium\b/i] },
  { label: 'Pandas', patterns: [/\bpandas\b/i] },
  { label: 'NumPy', patterns: [/\bnumpy\b/i] },
  { label: 'Power BI', patterns: [/\bpower\s*bi\b/i] },
  { label: 'Tableau', patterns: [/\btableau\b/i] },
  { label: 'Excel', patterns: [/\bexcel\b/i, /\bspreadsheets?\b/i] },
  { label: 'Machine Learning', patterns: [/\bmachine learning\b/i, /\bml\b/i] },
  { label: 'PyTorch', patterns: [/\bpytorch\b/i] },
  { label: 'TensorFlow', patterns: [/\btensorflow\b/i] },
  { label: 'Spark', patterns: [/\bspark\b/i, /\bpyspark\b/i] },
  { label: 'Airflow', patterns: [/\bairflow\b/i] },
  { label: 'HTML/CSS', patterns: [/\bhtml\b/i, /\bcss\b/i] },
  { label: 'Tailwind CSS', patterns: [/\btailwind\b/i] },
  { label: 'Figma', patterns: [/\bfigma\b/i] },
  { label: 'Jira', patterns: [/\bjira\b/i] },
  { label: 'Agile', patterns: [/\bagile\b/i, /\bscrum\b/i] },
];

function computeProfileCompleteness(profile: UnifiedMasterProfile) {
  const edu = profile.education?.[0];
  const skills = getAllProfileSkills(profile);
  const checks: Array<{ label: string; ok: boolean }> = [
    { label: 'Full Name', ok: Boolean(profile.basics.fullName?.trim()) },
    { label: 'Email', ok: Boolean(profile.basics.email?.trim()) },
    { label: 'Phone', ok: Boolean(profile.basics.phone?.trim()) },
    { label: 'Location', ok: Boolean(profile.basics.location?.trim()) },
    { label: 'College / University', ok: Boolean(edu?.institution?.trim()) },
    { label: 'Degree & Branch', ok: Boolean(edu?.degree?.trim()) },
    { label: 'Graduation Year', ok: Boolean(edu?.endYear?.trim()) },
    { label: 'CGPA / Percentage', ok: Boolean(edu?.score?.trim()) },
    { label: 'Primary Target Role', ok: Boolean(profile.basics.targetRole?.trim()) },
    { label: 'Core Skills (3+)', ok: skills.length >= 3 },
    { label: 'GitHub URL', ok: Boolean(profile.basics.github?.trim()) },
    { label: 'LinkedIn URL', ok: Boolean(profile.basics.linkedin?.trim()) },
    { label: 'Portfolio URL', ok: Boolean(profile.basics.portfolio?.trim()) },
    { label: 'Self-Intro', ok: Boolean(profile.basics.selfIntro?.trim()) },
  ];
  const completedCount = checks.filter((c) => c.ok).length;
  const missingFields = checks.filter((c) => !c.ok).map((c) => c.label);
  const completenessPct = Math.round((completedCount / checks.length) * 100);
  return {
    completenessPct,
    completedCount,
    totalFields: checks.length,
    missingFields,
    savedSkillCount: skills.length,
    targetRole: profile.basics.targetRole?.trim() || '',
    fullName: profile.basics.fullName?.trim() || '',
  };
}

function pct(num: number, den: number): number {
  if (den <= 0) return 0;
  return Math.round((num / den) * 100);
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const ent = await loadUserEntitlements(auth);
  const profile = normalizeUnifiedProfile(ent.profile as Partial<UnifiedMasterProfile>);
  const profileStats = computeProfileCompleteness(profile);

  type AppRow = {
    id: string;
    job_id: string | null;
    company_name: string;
    job_title: string;
    status: string;
    ats_score_before: number | null;
    ats_score_after: number | null;
    applied_date: string | null;
    created_at: string;
  };

  let apps: AppRow[] = [];
  let sessions: InterviewSessionRecord[] = [];

  if (auth.supabase && auth.mode === 'supabase') {
    const [appRes, sessRes] = await Promise.all([
      auth.supabase
        .from('applications')
        .select('id, job_id, company_name, job_title, status, ats_score_before, ats_score_after, applied_date, created_at')
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: false })
        .limit(500),
      auth.supabase
        .from('interview_sessions')
        .select('id, target_role, company_name, round_mode, status, is_sample, overall_score, scorecard, proctoring_report, created_at')
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: true })
        .limit(100),
    ]);
    if (!appRes.error && Array.isArray(appRes.data)) apps = appRes.data as AppRow[];
    if (!sessRes.error && Array.isArray(sessRes.data)) {
      sessions = sessRes.data as unknown as InterviewSessionRecord[];
    }
  }

  // Pipeline counts & cumulative conversion funnel
  const stageCounts = {
    saved: apps.filter((a) => a.status === 'saved').length,
    applied: apps.filter((a) => a.status === 'applied').length,
    assessment: apps.filter((a) => a.status === 'assessment').length,
    interview: apps.filter((a) => a.status === 'interview').length,
    offer: apps.filter((a) => a.status === 'offer').length,
    rejected: apps.filter((a) => a.status === 'rejected').length,
  };

  const offerReached = stageCounts.offer;
  const interviewReached = stageCounts.interview + offerReached;
  const oaReached = stageCounts.assessment + interviewReached;
  const appliedReached = stageCounts.applied + oaReached;
  const savedReached = stageCounts.saved + appliedReached;

  const appliedToOaPct = pct(oaReached, appliedReached);
  const oaToInterviewPct = pct(interviewReached, oaReached);
  const interviewToOfferPct = pct(offerReached, interviewReached);
  const appliedToActionPct = pct(oaReached, appliedReached);

  const funnel = [
    {
      key: 'saved',
      stage: 'Saved',
      count: savedReached,
      current: stageCounts.saved,
      conversionFromPrev: savedReached > 0 ? 100 : 0,
      dropOffFromPrev: 0,
    },
    {
      key: 'applied',
      stage: 'Applied',
      count: appliedReached,
      current: stageCounts.applied,
      conversionFromPrev: pct(appliedReached, savedReached),
      dropOffFromPrev: savedReached > 0 ? 100 - pct(appliedReached, savedReached) : 0,
    },
    {
      key: 'assessment',
      stage: 'OA / Test',
      count: oaReached,
      current: stageCounts.assessment,
      conversionFromPrev: appliedToOaPct,
      dropOffFromPrev: appliedReached > 0 ? 100 - appliedToOaPct : 0,
    },
    {
      key: 'interview',
      stage: 'Interview',
      count: interviewReached,
      current: stageCounts.interview,
      conversionFromPrev: oaToInterviewPct,
      dropOffFromPrev: oaReached > 0 ? 100 - oaToInterviewPct : 0,
    },
    {
      key: 'offer',
      stage: 'Offer',
      count: offerReached,
      current: stageCounts.offer,
      conversionFromPrev: interviewToOfferPct,
      dropOffFromPrev: interviewReached > 0 ? 100 - interviewToOfferPct : 0,
    },
  ];

  // Weekly Job-Hunt Velocity (last 6 rolling 7-day buckets)
  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const weeklyVelocity = Array.from({ length: 6 }, (_, idx) => {
    const startMs = now - (6 - idx) * weekMs;
    const endMs = startMs + weekMs;
    const label = formatShortDate(new Date(startMs));
    const applicationsCount = apps.filter((a) => {
      const ref = a.applied_date ? Date.parse(`${a.applied_date}T00:00:00Z`) : Date.parse(a.created_at);
      return Number.isFinite(ref) && ref >= startMs && ref < endMs;
    }).length;
    const interviewsCount = sessions.filter((s) => {
      const ref = Date.parse(s.created_at);
      return Number.isFinite(ref) && ref >= startMs && ref < endMs && s.status === 'completed';
    }).length;
    return {
      week: label,
      applications: applicationsCount,
      interviews: interviewsCount,
    };
  });

  // Interview Progression Series
  const scoredSessions = sessions.filter(
    (s) => s.status === 'completed' && s.scorecard && typeof s.scorecard.overall === 'number'
  );
  const interviewTrend = scoredSessions.map((s, idx) => {
    const sc = s.scorecard!;
    const rep = s.proctoring_report as ProctoringReport | null | undefined;
    const tag = (s.company_name || s.target_role || 'Session').slice(0, 14);
    return {
      sessionLabel: `S${idx + 1} · ${tag}`,
      date: formatShortDate(new Date(s.created_at)),
      overall: sc.overall,
      technical: sc.technicalDepth,
      clarity: sc.clarityCommunication,
      star: sc.starStructure,
      integrity: typeof rep?.integrity_score === 'number' ? rep.integrity_score : 100,
    };
  });

  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((sum, n) => sum + n, 0) / arr.length) : 0;

  const avgOverall = avg(interviewTrend.map((t) => t.overall));
  const avgTechnical = avg(interviewTrend.map((t) => t.technical));
  const avgClarity = avg(interviewTrend.map((t) => t.clarity));
  const avgStar = avg(interviewTrend.map((t) => t.star));

  const sessionsWithIntegrity = sessions.filter(
    (s) => s.proctoring_report && typeof s.proctoring_report.integrity_score === 'number'
  );
  const latestIntegritySession =
    sessionsWithIntegrity[sessionsWithIntegrity.length - 1] ?? null;
  const latestIntegrity = latestIntegritySession?.proctoring_report?.integrity_score ?? null;
  const latestIntegrityStatus =
    latestIntegritySession?.proctoring_report?.integrity_status ?? null;

  // Tailored ATS average (if any saved tailored resumes exist)
  const atsScores = apps
    .map((a) => a.ats_score_after)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const avgAtsScore = atsScores.length ? avg(atsScores) : null;

  // 5-Axis Career Readiness Radar
  const pipelineActivityScore = Math.min(
    100,
    appliedReached * 12 + oaReached * 16 + interviewReached * 22 + offerReached * 30
  );
  const commStarScore =
    interviewTrend.length > 0 ? Math.round((avgClarity + avgStar) / 2) : 0;
  const radarIntegrityScore = latestIntegrity ?? 0;

  const readinessRadar = [
    { axis: 'Profile', score: profileStats.completenessPct, fullMark: 100 },
    { axis: 'Pipeline', score: pipelineActivityScore, fullMark: 100 },
    { axis: 'Technical', score: avgTechnical, fullMark: 100 },
    { axis: 'Comm & STAR', score: commStarScore, fullMark: 100 },
    { axis: 'Integrity', score: radarIntegrityScore, fullMark: 100 },
  ];

  // Skill-Gap Frequency Analyzer (compares user skills against saved jobs OR live target-role market jobs)
  const userSkillsLower = new Set(getAllProfileSkills(profile).map((s) => s.toLowerCase()));
  // Also recognize skills mentioned in masterResumeText
  const resumeTextLower = (profile.basics.masterResumeText ?? '').toLowerCase();

  const pub = createSupabasePublicClient();
  let corpusTexts: string[] = [];
  let sourceLabel = 'Saved & Applied Roles';

  if (pub) {
    const jobIds = Array.from(
      new Set(apps.map((a) => a.job_id).filter((id): id is string => Boolean(id)))
    ).slice(0, 30);

    if (jobIds.length >= 3) {
      const { data: savedJobs } = await pub
        .from('jobs')
        .select('title, jd_text, role_category')
        .in('id', jobIds);
      if (Array.isArray(savedJobs) && savedJobs.length > 0) {
        corpusTexts = savedJobs.map((j) => `${j.title || ''} ${j.role_category || ''} ${j.jd_text || ''}`);
        sourceLabel = `Your ${savedJobs.length} Saved/Applied Direct-ATS Roles`;
      }
    }

    if (corpusTexts.length === 0) {
      const roleHint = (profile.basics.targetRole || '').trim();
      const firstKeyword = roleHint
        .split(/\s+/)
        .find((w) => w.length >= 4 && !/fresher|intern|junior|entry|level|associate/i.test(w));

      let query = pub
        .from('jobs')
        .select('title, jd_text, role_category, extracted_skills')
        .eq('is_active', true)
        .eq('is_true_fresher', true)
        .limit(40);
      if (firstKeyword) {
        query = query.or(`title.ilike.%${firstKeyword}%,role_category.ilike.%${firstKeyword}%`);
      }
      let { data: marketJobs } = await query;
      if (!Array.isArray(marketJobs) || marketJobs.length === 0) {
        const fallback = await pub
          .from('jobs')
          .select('title, jd_text, role_category, extracted_skills')
          .eq('is_active', true)
          .eq('is_true_fresher', true)
          .limit(40);
        marketJobs = fallback.data;
      }
      if (Array.isArray(marketJobs) && marketJobs.length > 0) {
        corpusTexts = marketJobs.map(
          (j) =>
            `${j.title || ''} ${j.role_category || ''} ${
              Array.isArray(j.extracted_skills) ? j.extracted_skills.join(' ') : ''
            } ${j.jd_text || ''}`
        );
        sourceLabel = firstKeyword
          ? `${marketJobs.length} Live "${firstKeyword}" Direct-ATS Roles`
          : `${marketJobs.length} Live Verified Fresher Roles`;
      }
    }
  }

  const sampleSize = corpusTexts.length;
  const matchedSkills: Array<{ skill: string; demandPct: number; matched: true; count: number }> = [];
  const missingSkills: Array<{ skill: string; demandPct: number; matched: false; count: number }> = [];

  if (sampleSize > 0) {
    for (const item of SKILL_DICTIONARY) {
      let count = 0;
      for (const txt of corpusTexts) {
        if (item.patterns.some((re) => re.test(txt))) count += 1;
      }
      if (count === 0) continue;
      const demandPct = Math.round((count / sampleSize) * 100);
      if (demandPct < 5) continue;

      const lower = item.label.toLowerCase();
      const hasSkill =
        userSkillsLower.has(lower) ||
        (lower === 'postgresql' && userSkillsLower.has('postgres')) ||
        (lower === 'rest apis' && (userSkillsLower.has('rest') || userSkillsLower.has('rest api'))) ||
        (resumeTextLower.length > 20 && item.patterns.some((re) => re.test(resumeTextLower)));

      if (hasSkill) {
        matchedSkills.push({ skill: item.label, demandPct, matched: true, count });
      } else {
        missingSkills.push({ skill: item.label, demandPct, matched: false, count });
      }
    }
  }

  matchedSkills.sort((a, b) => b.demandPct - a.demandPct);
  missingSkills.sort((a, b) => b.demandPct - a.demandPct);

  // Deterministic Smart Bottleneck Diagnosis (₹0 LLM Cost)
  const appsThisWeek = weeklyVelocity[weeklyVelocity.length - 1]?.applications ?? 0;
  let bottleneck: {
    severity: 'critical' | 'warning' | 'healthy';
    headline: string;
    explanation: string;
    ctaLabel: string;
    ctaHref: string;
  };

  if (profileStats.completenessPct < 60) {
    bottleneck = {
      severity: 'critical',
      headline: `Profile completeness is ${profileStats.completenessPct}% — finish autofill setup first`,
      explanation: `Missing ${profileStats.missingFields.slice(0, 3).join(', ')} weakens your AI-tailored resumes, referral DMs, and mock interview context.`,
      ctaLabel: 'Complete Unified Profile',
      ctaHref: '/extension',
    };
  } else if (appliedReached === 0) {
    bottleneck = {
      severity: 'warning',
      headline: 'Zero tracked applications yet — start building funnel data',
      explanation:
        'Apply to 3–5 verified 0–1 yr roles directly from the job board so FresherATS can measure your Applied → OA conversion.',
      ctaLabel: 'Browse Direct-ATS Jobs',
      ctaHref: '/',
    };
  } else if (appliedReached >= 5 && appliedToOaPct < 20) {
    bottleneck = {
      severity: 'critical',
      headline: `Low Applied → OA conversion (${appliedToOaPct}%) — ATS keyword gap likely`,
      explanation: `Out of ${appliedReached} applied role(s), only ${oaReached} reached OA/Interview. Tailor each resume to the exact JD before submitting.`,
      ctaLabel: 'Open Resume Studio',
      ctaHref: '/tailor/custom',
    };
  } else if (oaReached >= 3 && oaToInterviewPct < 40) {
    bottleneck = {
      severity: 'critical',
      headline: `OA → Interview conversion is ${oaToInterviewPct}% — focus on technical grilling`,
      explanation:
        'Your resume is passing screening, so prioritize adaptive technical & project deep-dive mock interviews to convert OAs.',
      ctaLabel: 'Start Proctored Mock',
      ctaHref: '/interview-prep',
    };
  } else if (scoredSessions.length === 0) {
    bottleneck = {
      severity: 'warning',
      headline: 'No completed mock interview scorecards yet',
      explanation:
        'Run a proctored AI video interview to benchmark Technical Depth, Communication, STAR Structure, and Camera Integrity.',
      ctaLabel: 'Start Proctored Mock',
      ctaHref: '/interview-prep',
    };
  } else if (latestIntegrity !== null && latestIntegrity < 70) {
    bottleneck = {
      severity: 'warning',
      headline: `Latest camera integrity dropped to ${latestIntegrity}% (${latestIntegrityStatus})`,
      explanation:
        'Stay in fullscreen, avoid tab switches, and keep your face centered to build clean interview habits before real hiring panels.',
      ctaLabel: 'Retake Clean Mock',
      ctaHref: '/interview-prep',
    };
  } else if (appsThisWeek === 0) {
    bottleneck = {
      severity: 'warning',
      headline: 'Momentum drop: 0 applications logged in the last 7 days',
      explanation:
        'Consistent weekly volume beats sporadic sprints. Aim for 3 tailored applications + 1 mock interview every week.',
      ctaLabel: 'Find Fresh Roles',
      ctaHref: '/',
    };
  } else {
    bottleneck = {
      severity: 'healthy',
      headline: 'Job-hunt momentum is healthy — keep stacking tailored apps & mocks',
      explanation: `You have ${appliedReached} tracked application(s), ${scoredSessions.length} completed mock interview(s), and ${profileStats.completenessPct}% profile readiness.`,
      ctaLabel: 'Open Job Tracker',
      ctaHref: '/applications',
    };
  }

  // Dynamic Next Best Action Queue
  const actions: Array<{ title: string; detail: string; href: string; cta: string; priority: 'High' | 'Medium' | 'Tip' }> = [];
  if (profileStats.missingFields.length > 0) {
    actions.push({
      title: `Fill ${profileStats.missingFields.length} missing profile field(s)`,
      detail: profileStats.missingFields.slice(0, 4).join(', '),
      href: '/extension',
      cta: 'Edit Unified Profile',
      priority: profileStats.completenessPct < 70 ? 'High' : 'Medium',
    });
  }
  if (missingSkills.length > 0) {
    actions.push({
      title: `Add proof for ${missingSkills.slice(0, 2).map((m) => m.skill).join(' & ')}`,
      detail: `Requested in up to ${missingSkills[0].demandPct}% of target roles.`,
      href: '/tailor/custom',
      cta: 'Resume Studio',
      priority: 'High',
    });
  }
  if (stageCounts.saved > 0) {
    actions.push({
      title: `Convert ${stageCounts.saved} Saved role(s) into Applied`,
      detail: 'Tailor resumes and ask alumni for referrals before applying.',
      href: '/applications',
      cta: 'Kanban Tracker',
      priority: 'Medium',
    });
  }
  actions.push({
    title:
      scoredSessions.length === 0
        ? 'Complete your first proctored AI mock interview'
        : 'Run another proctored mock to beat your average',
    detail:
      scoredSessions.length === 0
        ? 'Get Technical, Clarity, STAR & Camera Integrity scores.'
        : `Current average: ${avgOverall}/100 across ${scoredSessions.length} session(s).`,
    href: '/interview-prep',
    cta: 'Start Mock',
    priority: scoredSessions.length === 0 ? 'High' : 'Tip',
  });

  return NextResponse.json({
    hasActivity: apps.length > 0 || scoredSessions.length > 0,
    tierAccess: {
      fullAnalytics: hasProOrComplete(ent.plan, ent.planExpiresAt),
      plan: ent.plan,
    },
    profile: profileStats,
    pipeline: {
      stageCounts,
      totalAll: apps.length,
      totalApplied: appliedReached,
      appliedToOaPct,
      oaToInterviewPct,
      interviewToOfferPct,
      appliedToActionPct,
      funnel,
    },
    weeklyVelocity,
    interview: {
      completedCount: scoredSessions.length,
      totalSessions: sessions.length,
      avgOverall,
      avgTechnical,
      avgClarity,
      avgStar,
      avgAtsScore,
      latestIntegrity,
      latestIntegrityStatus,
      trend: interviewTrend,
    },
    readinessRadar,
    skillGap: {
      sampleSize,
      sourceLabel,
      matchedSkills: matchedSkills.slice(0, 6),
      missingSkills: missingSkills.slice(0, 6),
    },
    bottleneck,
    actions: actions.slice(0, 4),
    generatedAt: new Date().toISOString(),
  });
}
