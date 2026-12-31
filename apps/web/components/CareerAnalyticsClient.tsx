'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  AreaChart,
  Area,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import {
  BarChart3,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Briefcase,
  Video,
  FileText,
  ArrowRight,
  Loader2,
  Sparkles,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/AuthProvider';

interface FunnelItem {
  key: string;
  stage: string;
  count: number;
  current: number;
  conversionFromPrev: number;
  dropOffFromPrev: number;
}

interface SkillItem {
  skill: string;
  demandPct: number;
  matched: boolean;
  count: number;
}

interface DashboardPayload {
  hasActivity: boolean;
  tierAccess?: {
    fullAnalytics: boolean;
    plan: string;
  };
  profile: {
    completenessPct: number;
    completedCount: number;
    totalFields: number;
    missingFields: string[];
    savedSkillCount: number;
    targetRole: string;
    fullName: string;
  };
  pipeline: {
    stageCounts: Record<string, number>;
    totalAll: number;
    totalApplied: number;
    appliedToOaPct: number;
    oaToInterviewPct: number;
    interviewToOfferPct: number;
    appliedToActionPct: number;
    funnel: FunnelItem[];
  };
  weeklyVelocity: Array<{ week: string; applications: number; interviews: number }>;
  interview: {
    completedCount: number;
    totalSessions: number;
    avgOverall: number;
    avgTechnical: number;
    avgClarity: number;
    avgStar: number;
    avgAtsScore: number | null;
    latestIntegrity: number | null;
    latestIntegrityStatus: string | null;
    trend: Array<{
      sessionLabel: string;
      date: string;
      overall: number;
      technical: number;
      clarity: number;
      star: number;
      integrity: number;
    }>;
  };
  readinessRadar: Array<{ axis: string; score: number; fullMark: number }>;
  skillGap: {
    sampleSize: number;
    sourceLabel: string;
    matchedSkills: SkillItem[];
    missingSkills: SkillItem[];
  };
  bottleneck: {
    severity: 'critical' | 'warning' | 'healthy';
    headline: string;
    explanation: string;
    ctaLabel: string;
    ctaHref: string;
  };
  actions: Array<{
    title: string;
    detail: string;
    href: string;
    cta: string;
    priority: 'High' | 'Medium' | 'Tip';
  }>;
  generatedAt: string;
}

const FUNNEL_COLORS = ['#6366F1', '#8B5CF6', '#22D3EE', '#38BDF8', '#34D399'];

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#0B1120',
  border: '1px solid rgba(99,102,241,0.4)',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#F8FAFC',
};

export function CareerAnalyticsClient() {
  const { user, loading: authLoading, isConfigured, openAuthModal } = useAuth();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (isConfigured && !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/analytics/dashboard', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || 'Could not load career analytics.');
        return;
      }
      setData(json as DashboardPayload);
    } catch {
      setError('Network error while loading career analytics.');
    } finally {
      setLoading(false);
    }
  }, [isConfigured, user]);

  useEffect(() => {
    if (authLoading) return;
    void loadDashboard();
  }, [authLoading, loadDashboard]);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#6366F1]" />
      </div>
    );
  }

  if (isConfigured && !user) {
    return (
      <div className="relative z-10 mx-auto flex min-h-[65vh] max-w-xl items-center px-4 py-16">
        <div
          data-testid="dashboard-signin-prompt"
          className="glass-surface w-full rounded-2xl border border-[rgba(99,102,241,0.35)] bg-[#0B1120]/90 p-8 text-center"
        >
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[rgba(34,211,238,0.35)] bg-[#06B6D4]/10">
            <Lock className="h-6 w-6 text-[#22D3EE]" />
          </span>
          <h1 className="font-heading text-2xl font-bold text-[#F8FAFC]">
            Sign in for Your Career Analytics
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
            Track your real application conversion funnel, weekly job-hunt velocity, mock interview score trends, camera integrity, and target-role skill gaps from live Supabase data.
          </p>
          <Button
            variant="gradient"
            size="lg"
            className="mt-6"
            onClick={() => openAuthModal('/dashboard')}
          >
            Sign In to Unlock Dashboard
          </Button>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="relative z-10 mx-auto max-w-3xl px-4 py-16">
        <div className="glass-surface rounded-2xl border border-[#F43F5E]/40 bg-[#4C0519]/25 p-6 text-center">
          <p className="text-sm text-[#FDA4AF]">{error || 'Unable to load analytics.'}</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => void loadDashboard()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const bottleneckCls =
    data.bottleneck.severity === 'critical'
      ? 'border-[#F43F5E]/40 bg-[#4C0519]/25'
      : data.bottleneck.severity === 'warning'
        ? 'border-[#FBBF24]/40 bg-[#78350F]/20'
        : 'border-[#34D399]/35 bg-[#064E3B]/20';

  const bottleneckIconCls =
    data.bottleneck.severity === 'critical'
      ? 'text-[#FDA4AF]'
      : data.bottleneck.severity === 'warning'
        ? 'text-[#FDE68A]'
        : 'text-[#6EE7B7]';

  // Combine top matched + missing skills for ranked bar chart
  const skillChartData = [
    ...data.skillGap.matchedSkills.slice(0, 5),
    ...data.skillGap.missingSkills.slice(0, 6),
  ]
    .sort((a, b) => b.demandPct - a.demandPct)
    .slice(0, 10);

  const hasVelocityData = data.weeklyVelocity.some(
    (w) => w.applications > 0 || w.interviews > 0
  );
  const fullAnalytics = Boolean(data.tierAccess?.fullAnalytics);

  const LockedChartOverlay = ({ label }: { label: string }) => (
    <div
      data-testid="dashboard-locked-overlay"
      className="flex h-[270px] flex-col items-center justify-center gap-3 rounded-xl border border-[rgba(99,102,241,0.35)] bg-[#070B16]/85 p-6 text-center"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(34,211,238,0.35)] bg-[#06B6D4]/10">
        <Lock className="h-5 w-5 text-[#22D3EE]" />
      </span>
      <p className="font-heading text-sm font-bold text-[#F8FAFC]">{label}</p>
      <p className="max-w-xs text-[11px] leading-relaxed text-[#94A3B8]">
        Included in <strong>Pro Apply (₹299 / 3 months)</strong> and <strong>Placement Complete (₹599)</strong>. Free &amp; Starter see KPI cards + Application Funnel.
      </p>
      <Button asChild variant="gradient" size="sm">
        <Link href="/pricing?plan=pro_apply">Unlock Full Analytics (₹299) →</Link>
      </Button>
    </div>
  );

  return (
    <div
      data-testid="career-analytics-dashboard"
      className="relative z-10 mx-auto w-full max-w-[1440px] space-y-6 px-4 pb-20 pt-8 sm:px-6 lg:px-8"
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge variant="cyan" className="mb-2.5 font-mono text-[10px]">
            Live Supabase Telemetry • Zero Dummy Data
          </Badge>
          <h1 className="font-heading text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
            Career Analytics Dashboard
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {data.profile.fullName
              ? `Real-time funnel, readiness, interview progression, and skill-gap diagnostics for ${data.profile.fullName}.`
              : 'Real-time funnel, readiness, interview progression, and skill-gap diagnostics from your live FresherATS activity.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadDashboard()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Data
          </Button>
          <Button asChild variant="gradient" size="sm">
            <Link href="/interview-prep">
              <Video className="h-3.5 w-3.5" />
              Start Proctored Mock
            </Link>
          </Button>
        </div>
      </div>

      {/* Smart Bottleneck Diagnosis Banner */}
      <div
        data-testid="bottleneck-banner"
        className={`glass-surface flex flex-col justify-between gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center ${bottleneckCls}`}
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0B1120]/70">
            {data.bottleneck.severity === 'healthy' ? (
              <CheckCircle2 className={`h-5 w-5 ${bottleneckIconCls}`} />
            ) : (
              <AlertTriangle className={`h-5 w-5 ${bottleneckIconCls}`} />
            )}
          </span>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#CBD5E1]">
              Smart Bottleneck Diagnosis
            </p>
            <h2 className="mt-0.5 font-heading text-base font-bold text-[#F8FAFC]">
              {data.bottleneck.headline}
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#CBD5E1]">
              {data.bottleneck.explanation}
            </p>
          </div>
        </div>
        <Button asChild variant="gradient" size="sm" className="shrink-0 whitespace-nowrap">
          <Link href={data.bottleneck.ctaHref}>
            {data.bottleneck.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {/* Row 1 — 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* KPI 1: Profile Readiness */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Profile &amp; Autofill Readiness</span>
            <UserCheck className="h-4 w-4 text-[#A78BFA]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-[#F8FAFC]">
            {data.profile.completenessPct}%
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="brand-gradient-bg h-full rounded-full transition-all"
              style={{ width: `${data.profile.completenessPct}%` }}
            />
          </div>
          <p className="mt-2 truncate text-[11px] text-[#64748B]">
            {data.profile.missingFields.length > 0
              ? `Missing: ${data.profile.missingFields.slice(0, 2).join(', ')}${data.profile.missingFields.length > 2 ? ` +${data.profile.missingFields.length - 2}` : ''}`
              : 'All profile fields complete'}
          </p>
        </div>

        {/* KPI 2: Application Pipeline */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Application Pipeline</span>
            <Briefcase className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-[#22D3EE]">
            {data.pipeline.totalApplied}
          </p>
          <p className="mt-2.5 text-[11px] text-[#CBD5E1]">
            Applied → OA/Interview:{' '}
            <strong className="font-mono text-[#34D399]">
              {data.pipeline.appliedToActionPct}%
            </strong>
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {data.pipeline.totalAll} total tracked ({data.pipeline.stageCounts.saved ?? 0} saved)
          </p>
        </div>

        {/* KPI 3: Mock Interview Average */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Mock Interview Average</span>
            <TrendingUp className="h-4 w-4 text-[#34D399]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-[#34D399]">
            {data.interview.completedCount > 0 ? (
              <>
                {data.interview.avgOverall}
                <span className="text-base text-[#64748B]">/100</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="mt-2.5 text-[11px] text-[#CBD5E1]">
            {data.interview.completedCount} completed scorecard(s)
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {data.interview.avgAtsScore
              ? `Avg tailored ATS: ${data.interview.avgAtsScore}%`
              : 'Complete a mock to track trend'}
          </p>
        </div>

        {/* KPI 4: Proctoring Integrity */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Proctoring &amp; Integrity</span>
            <ShieldCheck className="h-4 w-4 text-[#FBBF24]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-[#FBBF24]">
            {data.interview.latestIntegrity !== null
              ? `${data.interview.latestIntegrity}%`
              : '—'}
          </p>
          <div className="mt-2.5">
            {data.interview.latestIntegrityStatus ? (
              <Badge
                variant={
                  data.interview.latestIntegrityStatus === 'Verified Clean'
                    ? 'verified'
                    : data.interview.latestIntegrityStatus === 'Minor Warnings'
                      ? 'mono'
                      : 'trap'
                }
                className="font-mono text-[10px]"
              >
                {data.interview.latestIntegrityStatus}
              </Badge>
            ) : (
              <span className="text-[11px] text-[#64748B]">No proctored run yet</span>
            )}
          </div>
        </div>
      </div>

      {/* Row 2 — Primary Charts (Funnel + 5-Axis Radar) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Application Conversion Funnel */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
                Application Conversion Funnel
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Cumulative stage reach across your real job tracker.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[#CBD5E1]">
                App→OA {data.pipeline.appliedToOaPct}%
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[#67E8F9]">
                OA→Int {data.pipeline.oaToInterviewPct}%
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[#6EE7B7]">
                Int→Off {data.pipeline.interviewToOfferPct}%
              </span>
            </div>
          </div>

          {data.pipeline.totalAll === 0 ? (
            <div className="flex h-[270px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 text-center">
              <Briefcase className="h-7 w-7 text-[#64748B]" />
              <p className="text-xs text-[#94A3B8]">No applications logged yet.</p>
              <Button asChild variant="outline" size="sm">
                <Link href="/">Browse Direct-ATS Jobs →</Link>
              </Button>
            </div>
          ) : (
            <div className="h-[270px] w-full min-w-0" data-testid="chart-funnel">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.pipeline.funnel}
                  layout="vertical"
                  margin={{ top: 6, right: 24, left: 10, bottom: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} stroke="#64748B" fontSize={11} />
                  <YAxis type="category" dataKey="stage" width={78} stroke="#CBD5E1" fontSize={11} />
                  <Tooltip
                    contentStyle={DARK_TOOLTIP_STYLE}
                    formatter={(value: unknown, _name: unknown, item: { payload?: FunnelItem }) => [
                      `${String(value)} reached (${item.payload?.conversionFromPrev ?? 0}% conv.)`,
                      'Pipeline',
                    ]}
                  />
                  <Bar dataKey="count" radius={[0, 8, 8, 0]} maxBarSize={32} isAnimationActive={false}>
                    {data.pipeline.funnel.map((entry, idx) => (
                      <Cell key={entry.key} fill={FUNNEL_COLORS[idx % FUNNEL_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right: Career Readiness 5-Axis Radar */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
              Career Readiness Profile
            </h2>
            <p className="text-xs text-[#94A3B8]">
              5-axis composite calculated from profile, pipeline, mock scores &amp; camera integrity.
            </p>
          </div>

          {!fullAnalytics ? (
            <LockedChartOverlay label="5-Axis Career Readiness Radar" />
          ) : (
            <div className="h-[270px] w-full min-w-0" data-testid="chart-radar">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={data.readinessRadar} outerRadius="72%">
                  <PolarGrid stroke="rgba(255,255,255,0.12)" />
                  <PolarAngleAxis dataKey="axis" stroke="#CBD5E1" fontSize={11} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 10 }} />
                  <Radar
                    name="Readiness"
                    dataKey="score"
                    stroke="#22D3EE"
                    fill="#6366F1"
                    fillOpacity={0.45}
                    isAnimationActive={false}
                  />
                  <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Row 3 — Weekly Velocity Area + Interview Progress Line */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Weekly Job-Hunt Momentum */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
              Weekly Job-Hunt Momentum (Last 6 Weeks)
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Applications logged vs. completed mock interviews per rolling week.
            </p>
          </div>

          {!fullAnalytics ? (
            <LockedChartOverlay label="Weekly Job-Hunt Momentum" />
          ) : !hasVelocityData ? (
            <div className="flex h-[270px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 text-center">
              <BarChart3 className="h-7 w-7 text-[#64748B]" />
              <p className="text-xs text-[#94A3B8]">
                Log applications or complete a mock interview to plot your weekly momentum.
              </p>
              <Button asChild variant="outline" size="sm">
                <Link href="/applications">Open Job Tracker →</Link>
              </Button>
            </div>
          ) : (
            <div className="h-[270px] w-full min-w-0" data-testid="chart-velocity">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.weeklyVelocity} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="appsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366F1" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="mocksGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="week" stroke="#94A3B8" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="#64748B" fontSize={11} />
                  <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area
                    type="monotone"
                    dataKey="applications"
                    name="Applications"
                    stroke="#818CF8"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#appsGrad)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="interviews"
                    name="Mock Interviews"
                    stroke="#22D3EE"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#mocksGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right: Mock Interview Progress & Integrity Trend */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
              Mock Interview Progress &amp; Camera Integrity
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Overall, Technical, Clarity &amp; Proctoring Integrity % across completed sessions.
            </p>
          </div>

          {!fullAnalytics ? (
            <LockedChartOverlay label="Mock Interview & Integrity Trend" />
          ) : data.interview.trend.length === 0 ? (
            <div className="flex h-[270px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 text-center">
              <Video className="h-7 w-7 text-[#64748B]" />
              <p className="text-xs text-[#94A3B8]">
                No scored mock interviews yet. Complete your first proctored session to unlock trends.
              </p>
              <Button asChild variant="gradient" size="sm">
                <Link href="/interview-prep">Start Proctored Mock →</Link>
              </Button>
            </div>
          ) : (
            <div className="h-[270px] w-full min-w-0" data-testid="chart-interview-trend">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.interview.trend} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="sessionLabel" stroke="#94A3B8" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} />
                  <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="overall" name="Overall" stroke="#34D399" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="technical" name="Technical" stroke="#22D3EE" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="clarity" name="Clarity" stroke="#A78BFA" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="integrity" name="Integrity %" stroke="#FBBF24" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Row 4 — Skill-Gap Analyzer + Next Best Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Target-Role Skill-Gap Analyzer */}
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
                Target-Role Skill-Gap Analyzer
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Demand % across {data.skillGap.sourceLabel} (emerald = matched, amber = missing).
              </p>
            </div>
            <Badge variant="mono" className="font-mono text-[10px]">
              {data.profile.savedSkillCount} saved skills
            </Badge>
          </div>

          {!fullAnalytics ? (
            <LockedChartOverlay label="Target-Role Skill-Gap Analyzer" />
          ) : skillChartData.length === 0 ? (
            <div className="flex h-[280px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 text-center">
              <Sparkles className="h-7 w-7 text-[#64748B]" />
              <p className="text-xs text-[#94A3B8]">
                Add your skills and target role in Unified Profile to analyze market skill gaps.
              </p>
              <Button asChild variant="outline" size="sm">
                <Link href="/extension">Edit Unified Profile →</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="h-[280px] w-full min-w-0" data-testid="chart-skill-gap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={skillChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 14, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} unit="%" stroke="#64748B" fontSize={11} />
                    <YAxis type="category" dataKey="skill" width={108} stroke="#CBD5E1" fontSize={11} />
                    <Tooltip
                      contentStyle={DARK_TOOLTIP_STYLE}
                      formatter={(val: unknown, _name: unknown, item: { payload?: SkillItem }) => [
                        `${String(val)}% of roles (${item.payload?.matched ? 'Matched in Profile' : 'Missing Gap'})`,
                        'Demand',
                      ]}
                    />
                    <Bar dataKey="demandPct" radius={[0, 6, 6, 0]} maxBarSize={22} isAnimationActive={false}>
                      {skillChartData.map((entry) => (
                        <Cell
                          key={entry.skill}
                          fill={entry.matched ? '#34D399' : '#F59E0B'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#34D399]" />
                  Matched ({data.skillGap.matchedSkills.length})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" />
                  Missing High-Demand ({data.skillGap.missingSkills.length})
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Data-Driven Action Queue & Quick Jumps */}
        <div className="glass-surface flex flex-col justify-between gap-5 rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B1120]/90 p-5 sm:p-6 lg:col-span-5">
          <div>
            <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
              Next Best Actions
            </h2>
            <p className="mb-4 text-xs text-[#94A3B8]">
              Ranked automatically from your live gaps &amp; pipeline data.
            </p>
            <div className="space-y-2.5">
              {data.actions.map((act, idx) => (
                <div
                  key={`${act.title}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-[rgba(9,11,20,0.65)] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-2">
                      <Badge
                        variant={
                          act.priority === 'High'
                            ? 'trap'
                            : act.priority === 'Medium'
                              ? 'cyan'
                              : 'verified'
                        }
                        className="font-mono text-[9px]"
                      >
                        {act.priority}
                      </Badge>
                    </div>
                    <p className="font-heading text-xs font-semibold text-[#F8FAFC]">
                      {act.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">
                      {act.detail}
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm" className="shrink-0 whitespace-nowrap text-[11px]">
                    <Link href={act.href}>{act.cta}</Link>
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-white/10 pt-4">
            <p className="mb-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              Quick Jumps
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline" size="sm" className="justify-start text-xs">
                <Link href="/extension">
                  <UserCheck className="h-3.5 w-3.5 text-[#A78BFA]" />
                  Unified Profile
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start text-xs">
                <Link href="/tailor/custom">
                  <FileText className="h-3.5 w-3.5 text-[#22D3EE]" />
                  Resume Studio
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start text-xs">
                <Link href="/applications">
                  <Briefcase className="h-3.5 w-3.5 text-[#34D399]" />
                  Kanban Tracker
                </Link>
              </Button>
              <Button asChild variant="gradient" size="sm" className="justify-start text-xs">
                <Link href="/interview-prep">
                  <Video className="h-3.5 w-3.5" />
                  Mock Interview
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
