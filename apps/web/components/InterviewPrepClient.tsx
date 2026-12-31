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

function MockInterviewQueryBridge() {
  const sp = useSearchParams();
  return (
    <MockInterviewStudio
      initialCompany={sp.get('company') ?? ''}
      initialRole={sp.get('role') ?? ''}
      initialJd={sp.get('jd') ?? ''}
      initialJobId={sp.get('jobId') ?? ''}
    />
  );
}

export function InterviewPrepClient() {
  const { user, plan, isPaid, loading: authLoading, isConfigured, signInWithGoogle } =
    useAuth();
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [prepApp, setPrepApp] = useState<ApplicationRecord | null>(null);
  const [prepKit, setPrepKit] = useState<InterviewPrepKit | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);

  const hasPlacementComplete = isPaid && plan === 'placement_complete';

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
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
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
            Practice live voice-and-text screening interviews with adaptive follow-ups and detailed scorecards, plus generate JD-specific Prep Kits grounded in your real resume.
          </p>
        </div>
        {hasPlacementComplete ? (
          <Button asChild variant="outline" size="sm">
            <Link href="/tailor/custom">+ Tailor Another Role</Link>
          </Button>
        ) : (
          <Button asChild variant="gradient" size="sm">
            <Link href="/pricing">View Plans &amp; Unlock →</Link>
          </Button>
        )}
      </div>

      {/* Primary Experience: Live Adaptive AI Mock Interview Studio */}
      <div className="mb-12">
        <Suspense
          fallback={
            <div className="glass-surface flex h-64 items-center justify-center rounded-2xl">
              <Loader2 className="h-6 w-6 animate-spin text-[#6366F1]" />
            </div>
          }
        >
          <MockInterviewQueryBridge />
        </Suspense>
      </div>

      {/* Secondary Section: Existing Saved Role Prep Kits */}
      <div className="mb-4 flex items-center justify-between border-t border-[rgba(255,255,255,0.08)] pt-8">
        <div>
          <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">
            Saved Role Interview Prep Kits
          </h2>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Written 5-tab playbooks tailored to each saved application in your vault.
          </p>
        </div>
      </div>

      {/* 4 Pillar Cards */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

      {/* Signed-out or Non-Placement-Complete Locked View */}
      {!hasPlacementComplete ? (
        <div className="glass-surface rounded-2xl border border-[rgba(34,211,238,0.3)] p-8 text-center">
          <Lock className="mx-auto mb-3 h-8 w-8 text-[#22D3EE]" />
          <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">
            {isConfigured && !user
              ? 'Sign in to access your Role Interview Prep Kits'
              : 'Upgrade to Placement Complete (₹599) to unlock Prep Kits'}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[#94A3B8]">
            One-time payment for 90 days (zero auto-debit, 50% OFF ₹1,199). Includes everything in
            Pro Apply plus the full 5-Tab AI Interview Prep Kit, unlimited +5 More Questions
            live drill, and personalized Referral DMs.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {isConfigured && !user ? (
              <Button variant="gradient" onClick={() => void signInWithGoogle()}>
                Sign in with Google
              </Button>
            ) : null}
            <Button asChild variant={isConfigured && !user ? 'outline' : 'gradient'}>
              <Link href="/pricing">View Placement Complete — ₹599 →</Link>
            </Button>
          </div>
        </div>
      ) : apps.length === 0 ? (
        <div className="glass-surface rounded-2xl p-10 text-center">
          <Sparkles className="mx-auto mb-3 h-7 w-7 text-[#A78BFA]" />
          <h2 className="font-heading text-lg font-semibold text-[#F8FAFC]">
            Tailor your first role to generate a Prep Kit
          </h2>
          <p className="mt-1.5 text-xs text-[#94A3B8]">
            Every saved tailored resume in your Vault gets its own JD-specific interview
            kit in 1 click.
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
                  Saved {formatRelativeTime(app.created_at)} • ATS{' '}
                  {app.ats_score_before ?? 0}% → {app.ats_score_after ?? 0}%
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="gradient"
                  size="sm"
                  className="flex-1"
                  onClick={() => void handleOpenPrep(app)}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {app.interview_prep ? 'Open Prep Kit' : 'Generate Prep Kit'}
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/applications">Vault</Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Prep Kit Drawer (reuses /api/applications/prep + live Drill Mode) */}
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
