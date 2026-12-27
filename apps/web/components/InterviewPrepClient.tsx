'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Loader2,
  Lock,
  MessageSquareQuote,
  Mic,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { ApplicationRecord, InterviewPrepKit } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatRelativeTime } from '@/lib/utils';
import { useAuth } from '@/components/AuthProvider';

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

export function InterviewPrepClient() {
  const { user, plan, isPaid, loading: authLoading, isConfigured, signInWithGoogle } =
    useAuth();
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [prepApp, setPrepApp] = useState<ApplicationRecord | null>(null);
  const [prepKit, setPrepKit] = useState<InterviewPrepKit | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [copiedDm, setCopiedDm] = useState(false);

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
    if (app.interview_prep) return;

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
            'Role Interview Prep Kit is included in Placement Complete (₹599 one-time for 3 months).'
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
            Role Interview Prep Kit
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#94A3B8]">
            Walk into every interview knowing the exact grill questions interviewers will
            ask about your own projects — plus honest defense scripts for missing JD skills.
          </p>
        </div>
        {hasPlacementComplete ? (
          <Button asChild variant="outline" size="sm">
            <Link href="/tailor/custom">+ Tailor Another Role</Link>
          </Button>
        ) : (
          <Button asChild variant="gradient" size="sm">
            <Link href="/pricing">Unlock Placement Complete — ₹599</Link>
          </Button>
        )}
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
            One-time payment for 90 days (zero auto-debit). Includes everything in
            Placement Season Pass plus unlimited JD-specific Project Grill Questions,
            Missing-Skill Defense scripts, 60-Second Intro Pitches, and Referral DMs.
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

      {/* Prep Kit Drawer (reuses /api/applications/prep cleanly) */}
      {prepApp ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-end bg-black/75 backdrop-blur-sm sm:items-stretch"
          onClick={() => setPrepApp(null)}
        >
          <div
            className="glass-surface flex h-[90vh] w-full max-w-xl flex-col border-l border-[rgba(99,102,241,0.35)] sm:h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[rgba(255,255,255,0.09)] p-5">
              <div>
                <Badge variant="cyan" className="mb-1.5">
                  Role Interview Prep Kit
                </Badge>
                <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
                  {prepApp.job_title}
                </h2>
                <p className="text-xs text-[#94A3B8]">{prepApp.company_name}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setPrepApp(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
              {prepLoading ? (
                <div className="flex items-center gap-2 py-12 text-[#94A3B8]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#6366F1]" />
                  Generating JD-specific Project Grill Questions &amp; Defense...
                </div>
              ) : prepError ? (
                <div className="glass-card space-y-3 rounded-xl border border-[rgba(34,211,238,0.35)] p-5 text-center">
                  <Lock className="mx-auto h-7 w-7 text-[#22D3EE]" />
                  <p className="text-[#94A3B8]">{prepError}</p>
                  <Button asChild variant="gradient" size="sm">
                    <Link href="/pricing">Upgrade to Placement Complete →</Link>
                  </Button>
                </div>
              ) : prepKit ? (
                <>
                  <div className="glass-card space-y-2 rounded-xl p-4">
                    <h3 className="font-heading text-sm font-semibold text-[#F8FAFC]">
                      60-Second Intro Pitch
                    </h3>
                    <p className="leading-relaxed text-[#CBD5E1]">
                      {prepKit.sixtySecondPitch}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="font-heading text-sm font-semibold text-[#A78BFA]">
                      Project Grill Questions
                    </h3>
                    {prepKit.projectGrillQuestions.map((item, idx) => (
                      <div key={idx} className="glass-card space-y-1.5 rounded-xl p-3.5">
                        <p className="font-semibold text-[#F8FAFC]">{item.question}</p>
                        <p className="leading-relaxed text-[#94A3B8]">
                          {item.howToAnswer}
                        </p>
                      </div>
                    ))}
                  </div>

                  {prepKit.missingSkillDefense.length > 0 ? (
                    <div className="space-y-2.5">
                      <h3 className="font-heading text-sm font-semibold text-[#FBBF24]">
                        Missing-Skill Interview Defense
                      </h3>
                      {prepKit.missingSkillDefense.map((item, idx) => (
                        <div key={idx} className="glass-card space-y-1 rounded-xl p-3.5">
                          <Badge variant="trap" className="font-mono text-[10px]">
                            {item.skill}
                          </Badge>
                          <p className="mt-1 leading-relaxed text-[#CBD5E1]">
                            {item.defenseScript}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="glass-card space-y-2 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-heading text-sm font-semibold text-[#34D399]">
                        Referral DM / Cold Email
                      </h3>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-[11px]"
                        onClick={async () => {
                          await navigator.clipboard.writeText(prepKit.referralDm);
                          setCopiedDm(true);
                          setTimeout(() => setCopiedDm(false), 1800);
                        }}
                      >
                        {copiedDm ? (
                          <Check className="h-3.5 w-3.5 text-[#34D399]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedDm ? 'Copied!' : 'Copy'}
                      </Button>
                    </div>
                    <p className="leading-relaxed text-[#CBD5E1]">{prepKit.referralDm}</p>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
