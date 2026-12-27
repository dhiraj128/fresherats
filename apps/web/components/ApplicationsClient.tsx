'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  FileText,
  Trophy,
  TrendingUp,
  Download,
  ExternalLink,
  Loader2,
  Sparkles,
  X,
  Lock,
  Copy,
  Check,
} from 'lucide-react';
import type {
  ApplicationRecord,
  ApplicationStatus,
  InterviewPrepKit,
  MasterProfile,
} from '@fresher-ats/shared';
import { EMPTY_MASTER_PROFILE } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatRelativeTime } from '@/lib/utils';
import { useAuth } from '@/components/AuthProvider';

const STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: string }> = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'assessment', label: 'Assessment' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
];

export function ApplicationsClient() {
  const { user, loading: authLoading, isConfigured, signInWithGoogle } = useAuth();
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [profile, setProfile] = useState<MasterProfile>(EMPTY_MASTER_PROFILE);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [prepApp, setPrepApp] = useState<ApplicationRecord | null>(null);
  const [prepKit, setPrepKit] = useState<InterviewPrepKit | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
  const [prepLockedMsg, setPrepLockedMsg] = useState<string | null>(null);
  const [copiedDm, setCopiedDm] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (isConfigured && !user) {
      setLoading(false);
      return;
    }
    Promise.all([
      fetch('/api/applications').then((r) => (r.ok ? r.json() : { applications: [] })),
      fetch('/api/profile').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([appRes, profRes]) => {
        setApps((appRes.applications ?? []) as ApplicationRecord[]);
        if (profRes?.profile) setProfile(profRes.profile as MasterProfile);
      })
      .finally(() => setLoading(false));
  }, [authLoading, isConfigured, user]);

  const handleStatusChange = async (id: string, status: ApplicationStatus) => {
    setUpdatingId(id);
    try {
      const res = await fetch('/api/applications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        setApps((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status } : item))
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRedownload = async (app: ApplicationRecord) => {
    const mod = await import('@/components/PdfPreview');
    await mod.downloadAtsPdf(
      profile,
      app.tailored_resume,
      `${app.company_name}_${app.job_title}_ATS.pdf`,
      app.tailored_resume.targetRoleTitle || app.job_title
    );
  };

  const handleOpenPrep = async (app: ApplicationRecord) => {
    setPrepApp(app);
    setPrepKit(app.interview_prep ?? null);
    setPrepLockedMsg(null);
    if (app.interview_prep) return;

    setPrepLoading(true);
    try {
      const res = await fetch('/api/applications/prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId: app.id }),
      });
      const data = await res.json();
      if (res.status === 403 && data?.locked) {
        setPrepLockedMsg(
          data.error ||
            'Role Interview Prep Kit is included in Placement Complete (₹599 one-time for 3 months).'
        );
      } else if (res.ok && data?.prepKit) {
        setPrepKit(data.prepKit as InterviewPrepKit);
      } else {
        setPrepLockedMsg(data?.error || 'Could not load interview prep kit.');
      }
    } finally {
      setPrepLoading(false);
    }
  };

  const totalApplied = apps.filter((a) =>
    ['applied', 'assessment', 'interview', 'offer', 'rejected'].includes(a.status)
  ).length;
  const savedResumes = apps.length;
  const interviews = apps.filter((a) => a.status === 'interview' || a.status === 'offer').length;
  const avgAtsScore =
    apps.length > 0
      ? Math.round(
          apps.reduce(
            (sum, a) => sum + (a.ats_score_after ?? a.tailored_resume.atsScoreAfter ?? 0),
            0
          ) / apps.length
        )
      : 0;

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#6366F1]" />
      </div>
    );
  }

  return (
    <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F8FAFC]">
            Application Tracker &amp; Resume Vault
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Track applications, re-download saved vector PDFs, and launch the Role Interview Prep Kit.
          </p>
        </div>
        <Button asChild variant="gradient" size="sm">
          <Link href="/tailor/custom">+ Tailor New Resume</Link>
        </Button>
      </div>

      {isConfigured && !user ? (
        <div className="glass-surface mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(99,102,241,0.35)] px-4 py-3 text-xs">
          <span className="text-[#CBD5E1]">
            Sign in with Google to view your saved tailored resumes and application tracker.
          </span>
          <Button variant="gradient" size="sm" onClick={() => void signInWithGoogle()}>
            Sign in with Google
          </Button>
        </div>
      ) : null}

      {/* 4 Glass KPI Cards */}
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Total Applied</span>
            <Briefcase className="h-4 w-4 text-[#A78BFA]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#F8FAFC]">{totalApplied}</p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Saved Resumes</span>
            <FileText className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#F8FAFC]">{savedResumes}</p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Interviews</span>
            <Trophy className="h-4 w-4 text-[#34D399]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#34D399]">{interviews}</p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Avg ATS Score</span>
            <TrendingUp className="h-4 w-4 text-[#FBBF24]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#F8FAFC]">{avgAtsScore}%</p>
        </div>
      </div>

      {/* High-Contrast Applications Table */}
      <div className="glass-surface overflow-x-auto rounded-xl">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-[rgba(255,255,255,0.09)] text-[11px] uppercase tracking-wider text-[#64748B]">
              <th className="px-5 py-3.5 font-semibold">Company &amp; Role</th>
              <th className="px-4 py-3.5 font-semibold">ATS Lift</th>
              <th className="px-4 py-3.5 font-semibold">Status</th>
              <th className="px-4 py-3.5 font-semibold">Saved</th>
              <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgba(255,255,255,0.06)]">
            {apps.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-xs text-[#94A3B8]">
                  No saved applications yet. Click{' '}
                  <span className="text-[#F8FAFC]">Tailor Resume</span> on any job to create
                  your first snapshot.
                </td>
              </tr>
            ) : (
              apps.map((app) => (
                <tr
                  key={app.id}
                  className="transition-colors hover:bg-[rgba(255,255,255,0.02)]"
                >
                  <td className="px-5 py-4">
                    <div className="font-heading text-sm font-semibold text-[#F8FAFC]">
                      {app.company_name}
                    </div>
                    <div className="text-xs text-[#94A3B8]">{app.job_title}</div>
                  </td>
                  <td className="px-4 py-4">
                    <Badge variant="verified" className="font-mono">
                      {app.ats_score_before ?? 0}% → {app.ats_score_after ?? 0}%
                    </Badge>
                  </td>
                  <td className="px-4 py-4">
                    <select
                      aria-label={`Status for ${app.company_name}`}
                      value={app.status}
                      disabled={updatingId === app.id}
                      onChange={(e) =>
                        void handleStatusChange(app.id, e.target.value as ApplicationStatus)
                      }
                      className="dark-input h-8 rounded-lg px-2.5 text-xs"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-[#090B14]">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-[#64748B]">
                    {formatRelativeTime(app.created_at)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleOpenPrep(app)}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
                        Prep Kit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRedownload(app)}
                      >
                        <Download className="h-3.5 w-3.5 text-[#22D3EE]" />
                        PDF
                      </Button>
                      <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                        <a
                          href={app.apply_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open apply link"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Role Interview Prep Kit Drawer */}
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
              ) : prepLockedMsg ? (
                <div className="glass-card space-y-3 rounded-xl border border-[rgba(34,211,238,0.35)] p-5 text-center">
                  <Lock className="mx-auto h-7 w-7 text-[#22D3EE]" />
                  <h3 className="font-heading text-sm font-bold text-[#F8FAFC]">
                    Unlock with Placement Complete (₹599)
                  </h3>
                  <p className="text-[#94A3B8]">{prepLockedMsg}</p>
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
                    <p className="leading-relaxed text-[#CBD5E1]">{prepKit.sixtySecondPitch}</p>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="font-heading text-sm font-semibold text-[#A78BFA]">
                      Project Grill Questions
                    </h3>
                    {prepKit.projectGrillQuestions.map((item, idx) => (
                      <div key={idx} className="glass-card space-y-1.5 rounded-xl p-3.5">
                        <p className="font-semibold text-[#F8FAFC]">{item.question}</p>
                        <p className="leading-relaxed text-[#94A3B8]">{item.howToAnswer}</p>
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
