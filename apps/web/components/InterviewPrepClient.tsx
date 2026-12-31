'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Loader2,
  Lock,
  MessageSquareQuote,
  Mic,
  ShieldAlert,
  Sparkles,
  Video,
  BookOpen,
} from 'lucide-react';
import type { ApplicationRecord, InterviewPrepKit } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatRelativeTime } from '@/lib/utils';
import { useAuth } from '@/components/AuthProvider';
import { PrepKitDrawer } from '@/components/PrepKitDrawer';
import { MockInterviewStudio } from '@/components/MockInterviewStudio';

const PREP_PILLARS = [
  {
    icon: <Mic className="h-4 w-4 text-[#22D3EE]" />,
    title: '60-Second Intro Pitch',
    desc: 'Role-tailored opening pitch grounded strictly in your real internship and projects.',
  },
  {
    icon: <MessageSquareQuote className="h-4 w-4 text-[#A78BFA]" />,
    title: 'JD-Specific Project Grill Questions',
    desc: 'Hard technical follow-ups interviewers ask about your architecture, bottlenecks & metrics.',
  },
  {
    icon: <ShieldAlert className="h-4 w-4 text-[#FBBF24]" />,
    title: 'Missing-Skill Defense Scripts',
    desc: 'Honest, confident bridges when a JD asks for tools you have not shipped in production yet.',
  },
  {
    icon: <Sparkles className="h-4 w-4 text-[#34D399]" />,
    title: 'Tailored Referral DM / Cold Email',
    desc: 'Copy-ready message referencing your strongest matching project for LinkedIn outreach.',
  },
];

function InterviewPrepContent() {
  const sp = useSearchParams();
  const initialTab = sp.get('tab') === 'kit' ? 'kit' : 'mock';
  const [activeTab, setActiveTab] = useState<'mock' | 'kit'>(initialTab);

  const { user, plan, isPaid, loading: authLoading, isConfigured, openAuthModal } =
    useAuth();
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [prepApp, setPrepApp] = useState<ApplicationRecord | null>(null);
  const [prepKit, setPrepKit] = useState<InterviewPrepKit | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);

  const hasPlacementComplete = isPaid && plan === 'placement_complete';

  useEffect(() => {
    if (sp.get('tab') === 'kit') setActiveTab('kit');
  }, [sp]);

  useEffect(() => {
    if (authLoading) return;
    if (isConfigured && !user) {
      setLoading(false);
      return;
    }
    fetch('/api/applications')
      .then((r) => (r.ok ? r.json() : { applications: [] }))
      .then((data) => setApps((data.applications ?? []) as ApplicationRecord[]))
      .finally(() => setLoading(false));
  }, [authLoading, isConfigured, user]);

  const handleOpenPrep = async (app: ApplicationRecord) => {
    setPrepApp(app);
    setPrepKit(app.interview_prep ?? null);
    setPrepError(null);
    if (app.interview_prep?.roleScenarioQuestions?.length) return;

    setPrepLoading(true);
    try {
      const res = await fetch('/api/applications/prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId: app.id }),
      });
      const data = await res.json();
      if (res.ok && data?.prepKit) {
        const kit = data.prepKit as InterviewPrepKit;
        setPrepKit(kit);
        setApps((prev) =>
          prev.map((row) =>
            row.id === app.id ? { ...row, interview_prep: kit } : row
          )
        );
      } else {
        setPrepError(
          data?.error ||
            'Full 5-Tab AI Interview Prep Kit is included in Placement Complete (₹599 — 50% OFF ₹1,199, one-time for 3 months).'
        );
      }
    } finally {
      setPrepLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#6366F1]" />
      </div>
    );
  }

  return (
    <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge variant={hasPlacementComplete ? 'verified' : 'cyan'} className="mb-3">
            {hasPlacementComplete
              ? 'Placement Complete Active'
              : 'Included in Placement Complete — ₹599'}
          </Badge>
          <h1 className="font-heading text-3xl font-bold text-[#F8FAFC]">
            AI Mock Interview Studio &amp; Prep Kit
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#94A3B8]">
            Switch seamlessly between proctored live-camera mock interviews (Basic / Medium / Hard) and your full 5-Tab JD-specific AI Interview Prep Kit with unlimited +5 More Questions Live Drill.
          </p>
        </div>
        {hasPlacementComplete ? (
          <Button asChild variant="outline" size="sm">
            <Link href="/tailor/custom">+ Tailor Another Role</Link>
          </Button>
        ) : (
          <Button asChild variant="gradient" size="sm" data-testid="prep-view-plans-btn">
            <Link href="/pricing?plan=placement_complete">View Plans &amp; Unlock →</Link>
          </Button>
        )}
      </div>

      {/* Crisp Dark 2-Sub-Tab Bar */}
      <div
        className="mb-8 inline-flex w-full flex-wrap gap-2 rounded-xl border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.75)] p-1.5 sm:w-auto"
        role="tablist"
        aria-label="Interview Prep tools"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mock'}
          data-testid="interview-subtab-mock"
          onClick={() => setActiveTab('mock')}
          className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-xs font-semibold transition-all sm:flex-initial ${
            activeTab === 'mock'
              ? 'bg-[rgba(99,102,241,0.22)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.45)]'
              : 'text-[#94A3B8] hover:bg-white/[0.05] hover:text-[#F8FAFC]'
          }`}
        >
          <Video className="h-3.5 w-3.5 text-[#22D3EE]" />
          Proctored AI Mock Interview
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'kit'}
          data-testid="interview-subtab-kit"
          onClick={() => setActiveTab('kit')}
          className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-xs font-semibold transition-all sm:flex-initial ${
            activeTab === 'kit'
              ? 'bg-[rgba(99,102,241,0.22)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.45)]'
              : 'text-[#94A3B8] hover:bg-white/[0.05] hover:text-[#F8FAFC]'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 text-[#A78BFA]" />
          5-Tab AI Interview Prep Kit
        </button>
      </div>

      {/* Sub-Tab 1: Proctored AI Mock Interview */}
      {activeTab === 'mock' ? (
        <MockInterviewStudio
          initialCompany={sp.get('company') ?? ''}
          initialRole={sp.get('role') ?? ''}
          initialJd={sp.get('jd') ?? ''}
          initialJobId={sp.get('jobId') ?? ''}
        />
      ) : (
        /* Sub-Tab 2: Restored Full 5-Tab AI Interview Prep Kit + Unlimited +5 Drill */
        <div data-testid="five-tab-prep-kit-panel" className="space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PREP_PILLARS.map((item) => (
              <div key={item.title} className="glass-card rounded-xl p-5">
                <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.75)]">
                  {item.icon}
                </span>
                <h2 className="font-heading text-sm font-semibold text-[#F8FAFC]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          {!hasPlacementComplete ? (
            <div className="glass-surface rounded-2xl border border-[rgba(34,211,238,0.3)] p-8 text-center">
              <Lock className="mx-auto mb-3 h-8 w-8 text-[#22D3EE]" />
              <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">
                {isConfigured && !user
                  ? 'Sign in to access your 5-Tab AI Interview Prep Kits'
                  : 'Upgrade to Placement Complete (₹599) to unlock Prep Kits'}
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[#94A3B8]">
                One-time payment for 3 months (zero auto-debit, 50% OFF ₹1,199). Unlocks the full
                5-Tab AI Interview Prep Kit, unlimited +5 More Questions Live Drill, unlimited
                Proctored Live-Camera Mock Interviews, and Outreach Studio.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {isConfigured && !user ? (
                  <Button variant="gradient" onClick={() => openAuthModal('/interview-prep?tab=kit')}>
                    Sign In
                  </Button>
                ) : null}
                <Button asChild variant={isConfigured && !user ? 'outline' : 'gradient'}>
                  <Link href="/pricing?plan=placement_complete">
                    View Placement Complete — ₹599 →
                  </Link>
                </Button>
              </div>
            </div>
          ) : apps.length === 0 ? (
            <div className="glass-surface rounded-2xl p-10 text-center">
              <Sparkles className="mx-auto mb-3 h-7 w-7 text-[#A78BFA]" />
              <h2 className="font-heading text-lg font-semibold text-[#F8FAFC]">
                Tailor your first role to generate a 5-Tab Prep Kit
              </h2>
              <p className="mt-1.5 text-xs text-[#94A3B8]">
                Every saved application in your tracker gets a JD-specific 5-tab interview
                playbook + unlimited +5 More Questions Live Drill in 1 click.
              </p>
              <Button asChild variant="gradient" size="sm" className="mt-5">
                <Link href="/tailor/custom">Open Resume Studio →</Link>
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {apps.map((app) => (
                <div
                  key={app.id}
                  data-testid={`prep-kit-card-${app.id}`}
                  className="glass-card flex flex-col justify-between gap-4 rounded-xl p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-heading text-base font-bold text-[#F8FAFC]">
                          {app.company_name}
                        </h3>
                        <p className="text-xs text-[#94A3B8]">{app.job_title}</p>
                      </div>
                      <Badge variant={app.interview_prep ? 'verified' : 'cyan'}>
                        {app.interview_prep ? 'Kit Ready' : 'Generate'}
                      </Badge>
                    </div>
                    <p className="mt-2.5 font-mono text-[11px] text-[#64748B]">
                      Saved {formatRelativeTime(app.created_at)}
                      {app.ats_score_after
                        ? ` • ATS ${app.ats_score_before ?? 0}% → ${app.ats_score_after}%`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="gradient"
                      size="sm"
                      data-testid={`open-prep-kit-btn-${app.id}`}
                      className="flex-1"
                      onClick={() => void handleOpenPrep(app)}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {app.interview_prep ? 'Open 5-Tab Prep Kit' : 'Generate 5-Tab Prep Kit'}
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link href="/applications">Tracker</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Prep Kit Drawer (reuses /api/applications/prep + unlimited +5 More Questions Live Drill) */}
      {prepApp ? (
        <PrepKitDrawer
          app={prepApp}
          prepKit={prepKit}
          loading={prepLoading}
          lockedMessage={prepError}
          onClose={() => setPrepApp(null)}
          onPrepKitUpdated={(next) => {
            setPrepKit(next);
            setApps((prev) =>
              prev.map((row) =>
                row.id === prepApp.id ? { ...row, interview_prep: next } : row
              )
            );
          }}
        />
      ) : null}
    </div>
  );
}

export function InterviewPrepClient() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#6366F1]" />
        </div>
      }
    >
      <InterviewPrepContent />
    </Suspense>
  );
}
