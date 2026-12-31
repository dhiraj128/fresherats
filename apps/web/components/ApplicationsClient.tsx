'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Briefcase,
  ClipboardCheck,
  Trophy,
  Sparkles,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  LayoutGrid,
  Table as TableIcon,
  Trash2,
  X,
  Calendar,
  StickyNote,
  Archive,
  Video,
  BarChart3,
} from 'lucide-react';
import type {
  ApplicationStatus,
  InterviewPrepKit,
  MasterProfile,
} from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { formatRelativeTime } from '@/lib/utils';
import { useAuth } from '@/components/AuthProvider';
import { useUnifiedProfile } from '@/components/UnifiedProfileProvider';
import { PrepKitDrawer } from '@/components/PrepKitDrawer';
import type { ExtendedApplicationRecord } from '@/lib/career-types';

const PIPELINE_STAGES: Array<{
  value: ApplicationStatus;
  label: string;
  accent: string;
}> = [
  { value: 'saved', label: 'Saved', accent: 'border-[#64748B]/40 text-[#CBD5E1]' },
  { value: 'applied', label: 'Applied', accent: 'border-[#6366F1]/45 text-[#C7D2FE]' },
  { value: 'assessment', label: 'OA / Test', accent: 'border-[#22D3EE]/45 text-[#67E8F9]' },
  { value: 'interview', label: 'Interview', accent: 'border-[#A78BFA]/45 text-[#DDD6FE]' },
  { value: 'offer', label: 'Offer', accent: 'border-[#34D399]/50 text-[#6EE7B7]' },
];

const ALL_STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: string }> = [
  ...PIPELINE_STAGES.map((s) => ({ value: s.value, label: s.label })),
  { value: 'rejected', label: 'Rejected / Archived' },
];

export function ApplicationsClient() {
  const {
    user,
    loading: authLoading,
    isConfigured,
    openAuthModal,
    setTrial,
    openUpgradeModal,
    refreshProfileMeta,
  } = useAuth();
  const { profile } = useUnifiedProfile();

  const [apps, setApps] = useState<ExtendedApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [showArchived, setShowArchived] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add Application Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [form, setForm] = useState({
    companyName: '',
    jobTitle: '',
    applyUrl: '',
    status: 'applied' as ApplicationStatus,
    appliedDate: new Date().toISOString().slice(0, 10),
    followUpDate: '',
    notes: '',
  });

  // Notes / Dates Editor Drawer
  const [editApp, setEditApp] = useState<ExtendedApplicationRecord | null>(null);
  const [editAppliedDate, setEditAppliedDate] = useState('');
  const [editFollowUpDate, setEditFollowUpDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Prep Kit Drawer
  const [prepApp, setPrepApp] = useState<ExtendedApplicationRecord | null>(null);
  const [prepKit, setPrepKit] = useState<InterviewPrepKit | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
  const [prepLockedMsg, setPrepLockedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (isConfigured && !user) {
      setLoading(false);
      return;
    }
    fetch('/api/applications', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { applications: [] }))
      .then((appRes) => {
        setApps((appRes.applications ?? []) as ExtendedApplicationRecord[]);
        if (appRes?.trial) setTrial(appRes.trial);
      })
      .finally(() => setLoading(false));
  }, [authLoading, isConfigured, user, setTrial]);

  const handlePatch = async (
    id: string,
    patch: Partial<{
      status: ApplicationStatus;
      applied_date: string | null;
      follow_up_date: string | null;
      notes: string | null;
    }>
  ) => {
    setUpdatingId(id);
    const previous = apps;
    // Optimistic UI update
    setApps((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    try {
      const res = await fetch('/api/applications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.application) {
        setApps((prev) =>
          prev.map((item) =>
            item.id === id ? (data.application as ExtendedApplicationRecord) : item
          )
        );
        if (data?.trial) setTrial(data.trial);
        return true;
      }
      // Rollback on failure
      setApps(previous);
      if (res.status === 403 && data?.code === 'TRIAL_LIMIT_REACHED') {
        if (data?.trial) setTrial(data.trial);
        openUpgradeModal({ reason: data.reason, message: data.error });
        void refreshProfileMeta();
      }
      return false;
    } catch {
      setApps(previous);
      return false;
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const previous = apps;
    setApps((prev) => prev.filter((a) => a.id !== id));
    try {
      const res = await fetch(`/api/applications?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) setApps(previous);
      if (editApp?.id === id) setEditApp(null);
    } catch {
      setApps(previous);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!form.companyName.trim() || !form.jobTitle.trim()) {
      setAddError('Company name and job title are required.');
      return;
    }
    setAddSaving(true);
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: form.companyName.trim(),
          jobTitle: form.jobTitle.trim(),
          applyUrl: form.applyUrl.trim() || 'https://www.fresherats.in',
          status: form.status,
          applied_date: form.appliedDate || null,
          follow_up_date: form.followUpDate || null,
          notes: form.notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data?.code === 'TRIAL_LIMIT_REACHED') {
          if (data?.trial) setTrial(data.trial);
          openUpgradeModal({ reason: data.reason, message: data.error });
          setAddOpen(false);
          return;
        }
        setAddError(data?.error || 'Could not add application.');
        return;
      }
      if (data?.application) {
        setApps((prev) => [data.application as ExtendedApplicationRecord, ...prev]);
      }
      if (data?.trial) setTrial(data.trial);
      setForm({
        companyName: '',
        jobTitle: '',
        applyUrl: '',
        status: 'applied',
        appliedDate: new Date().toISOString().slice(0, 10),
        followUpDate: '',
        notes: '',
      });
      setAddOpen(false);
    } finally {
      setAddSaving(false);
    }
  };

  const openDetails = (app: ExtendedApplicationRecord) => {
    setEditApp(app);
    setEditAppliedDate(app.applied_date ?? '');
    setEditFollowUpDate(app.follow_up_date ?? '');
    setEditNotes(app.notes ?? '');
  };

  const saveDetails = async () => {
    if (!editApp) return;
    setEditSaving(true);
    const ok = await handlePatch(editApp.id, {
      applied_date: editAppliedDate || null,
      follow_up_date: editFollowUpDate || null,
      notes: editNotes.trim() || null,
    });
    setEditSaving(false);
    if (ok) setEditApp(null);
  };

  const handleRedownload = async (app: ExtendedApplicationRecord) => {
    const mod = await import('@/components/PdfPreview');
    await mod.downloadAtsPdf(
      profile as MasterProfile,
      app.tailored_resume,
      `${app.company_name}_${app.job_title}_ATS.pdf`,
      app.tailored_resume.targetRoleTitle || app.job_title
    );
  };

  const handleOpenPrep = async (app: ExtendedApplicationRecord) => {
    setPrepApp(app);
    setPrepKit(app.interview_prep ?? null);
    setPrepLockedMsg(null);
    if (app.interview_prep?.roleScenarioQuestions?.length) return;
    setPrepLoading(true);
    try {
      const res = await fetch('/api/applications/prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId: app.id }),
      });
      const data = await res.json();
      if (res.status === 403 && data?.locked) {
        setPrepLockedMsg(data.error || 'Upgrade to unlock full 5-Tab AI Interview Prep Kit.');
      } else if (res.ok && data?.prepKit) {
        setPrepKit(data.prepKit as InterviewPrepKit);
      } else {
        setPrepLockedMsg(data?.error || 'Could not load interview prep kit.');
      }
    } finally {
      setPrepLoading(false);
    }
  };

  const visibleApps = useMemo(
    () => (showArchived ? apps : apps.filter((a) => a.status !== 'rejected')),
    [apps, showArchived]
  );

  const archivedCount = apps.filter((a) => a.status === 'rejected').length;
  const totalApplied = apps.filter((a) =>
    ['applied', 'assessment', 'interview', 'offer', 'rejected'].includes(a.status)
  ).length;
  const oaCount = apps.filter((a) => a.status === 'assessment').length;
  const interviewsCount = apps.filter((a) => a.status === 'interview').length;
  const offersCount = apps.filter((a) => a.status === 'offer').length;

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#6366F1]" />
      </div>
    );
  }

  return (
    <div className="relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6">
      {/* Header Row */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F8FAFC]">
            Applications &amp; Job Tracker
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Manage every application across Saved, Applied, OA / Test, Interview &amp; Offer with real Supabase sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[rgba(255,255,255,0.1)] bg-[rgba(9,11,20,0.6)] p-0.5">
            <button
              type="button"
              onClick={() => setView('kanban')}
              data-testid="tracker-view-kanban"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                view === 'kanban'
                  ? 'bg-[rgba(99,102,241,0.22)] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setView('table')}
              data-testid="tracker-view-table"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                view === 'table'
                  ? 'bg-[rgba(99,102,241,0.22)] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              Table
            </button>
          </div>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="border-[rgba(34,211,238,0.35)] text-[#67E8F9] hover:bg-[#06B6D4]/15"
          >
            <Link href="/dashboard" data-testid="tracker-analytics-link">
              <BarChart3 className="h-3.5 w-3.5" />
              Analytics ↗
            </Link>
          </Button>

          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
              showArchived
                ? 'border-[#FBBF24]/45 bg-[#78350F]/30 text-[#FDE68A]'
                : 'border-[rgba(255,255,255,0.1)] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Archived ({archivedCount})
          </button>

          <Button
            type="button"
            variant="gradient"
            size="sm"
            data-testid="tracker-add-btn"
            onClick={() => {
              if (isConfigured && !user) {
                openAuthModal('/applications');
                return;
              }
              setAddOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Application
          </Button>
        </div>
      </div>

      {isConfigured && !user ? (
        <div className="glass-surface mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(99,102,241,0.35)] px-4 py-3 text-xs">
          <span className="text-[#CBD5E1]">
            Sign in to save, update, and track all your applications across devices.
          </span>
          <Button variant="gradient" size="sm" onClick={() => openAuthModal('/applications')}>
            Sign In
          </Button>
        </div>
      ) : null}

      {/* Top KPI Row: 4 Dark Stat Cards */}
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
            <span className="text-xs text-[#94A3B8]">OA / Test</span>
            <ClipboardCheck className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#22D3EE]">{oaCount}</p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Interviews</span>
            <Sparkles className="h-4 w-4 text-[#C084FC]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#C084FC]">{interviewsCount}</p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Offers</span>
            <Trophy className="h-4 w-4 text-[#34D399]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#34D399]">{offersCount}</p>
        </div>
      </div>

      {/* Kanban View */}
      {view === 'kanban' ? (
        <div
          data-testid="tracker-kanban-board"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5"
        >
          {PIPELINE_STAGES.map((stage) => {
            const stageItems = visibleApps.filter((a) => a.status === stage.value);
            return (
              <div
                key={stage.value}
                data-stage-col={stage.value}
                className="flex min-h-[260px] flex-col rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(11,15,29,0.72)] p-3"
              >
                <div
                  className={`mb-3 flex items-center justify-between rounded-lg border bg-[rgba(9,11,20,0.65)] px-3 py-2 ${stage.accent}`}
                >
                  <span className="font-heading text-xs font-bold">{stage.label}</span>
                  <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-mono text-[10px] font-semibold">
                    {stageItems.length}
                  </span>
                </div>

                <div className="flex-1 space-y-2.5">
                  {stageItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[rgba(255,255,255,0.07)] px-3 py-6 text-center text-[11px] text-[#64748B]">
                      No roles in {stage.label}
                    </div>
                  ) : (
                    stageItems.map((app) => (
                      <div
                        key={app.id}
                        data-app-card={app.id}
                        className="glass-card rounded-xl p-3 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-heading text-xs font-bold text-[#F8FAFC]">
                              {app.company_name}
                            </p>
                            <p className="line-clamp-2 text-[11px] leading-snug text-[#94A3B8]">
                              {app.job_title}
                            </p>
                          </div>
                          {app.apply_url && app.apply_url.startsWith('http') ? (
                            <a
                              href={app.apply_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${app.company_name} link`}
                              className="shrink-0 text-[#64748B] hover:text-[#22D3EE]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </div>

                        {app.applied_date || app.follow_up_date ? (
                          <div className="flex flex-wrap gap-1.5 font-mono text-[10px] text-[#94A3B8]">
                            {app.applied_date ? (
                              <span className="inline-flex items-center gap-1 rounded bg-white/[0.04] px-1.5 py-0.5">
                                <Calendar className="h-2.5 w-2.5" />
                                {app.applied_date}
                              </span>
                            ) : null}
                            {app.follow_up_date ? (
                              <span className="inline-flex items-center gap-1 rounded border border-[#22D3EE]/30 bg-[#06B6D4]/10 px-1.5 py-0.5 text-[#67E8F9]">
                                F/U: {app.follow_up_date}
                              </span>
                            ) : null}
                          </div>
                        ) : null}

                        {app.notes ? (
                          <p className="line-clamp-2 rounded bg-[rgba(9,11,20,0.65)] px-2 py-1 text-[10px] text-[#CBD5E1]">
                            {app.notes}
                          </p>
                        ) : null}

                        <select
                          aria-label={`Move ${app.company_name}`}
                          value={app.status}
                          disabled={updatingId === app.id}
                          onChange={(e) =>
                            void handlePatch(app.id, {
                              status: e.target.value as ApplicationStatus,
                            })
                          }
                          className="dark-input h-7 w-full rounded-md px-2 text-[11px]"
                        >
                          {ALL_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value} className="bg-[#090B14]">
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center justify-between gap-1 pt-0.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openDetails(app)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]"
                            >
                              <StickyNote className="h-3 w-3" />
                              Notes
                            </button>
                            <Link
                              href={`/interview-prep?company=${encodeURIComponent(
                                app.company_name
                              )}&role=${encodeURIComponent(app.job_title)}${
                                app.job_id ? `&jobId=${encodeURIComponent(app.job_id)}` : ''
                              }`}
                              data-testid={`tracker-mock-btn-${app.id}`}
                              className="inline-flex items-center gap-1 rounded border border-[rgba(99,102,241,0.3)] bg-[rgba(99,102,241,0.12)] px-1.5 py-0.5 text-[10px] font-medium text-[#C7D2FE] hover:bg-[rgba(99,102,241,0.22)]"
                              title="Practice proctored mock interview for this role"
                            >
                              <Video className="h-2.5 w-2.5" />
                              Mock
                            </Link>
                          </div>
                          <div className="flex items-center gap-1">
                            {app.ats_score_after ? (
                              <button
                                type="button"
                                onClick={() => void handleRedownload(app)}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] text-[#22D3EE] hover:bg-[#06B6D4]/15"
                                title="Download tailored PDF"
                              >
                                <Download className="h-3 w-3" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => void handleDelete(app.id)}
                              disabled={deletingId === app.id}
                              aria-label={`Delete ${app.company_name}`}
                              className="rounded p-1 text-[#64748B] hover:bg-[#F43F5E]/15 hover:text-[#FCA5A5]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Table View */
        <div
          data-testid="tracker-table-view"
          className="glass-surface overflow-x-auto rounded-xl"
        >
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.09)] text-[11px] uppercase tracking-wider text-[#64748B]">
                <th className="px-5 py-3.5 font-semibold">Company &amp; Role</th>
                <th className="px-4 py-3.5 font-semibold">Stage</th>
                <th className="px-4 py-3.5 font-semibold">Applied</th>
                <th className="px-4 py-3.5 font-semibold">Follow-Up</th>
                <th className="px-4 py-3.5 font-semibold">ATS Lift</th>
                <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(255,255,255,0.06)]">
              {visibleApps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-xs text-[#94A3B8]">
                    No applications tracked yet. Click <strong>+ Add Application</strong> or click{' '}
                    <strong>Apply Direct</strong> on any job card.
                  </td>
                </tr>
              ) : (
                visibleApps.map((app) => (
                  <tr key={app.id} className="transition-colors hover:bg-[rgba(255,255,255,0.02)]">
                    <td className="px-5 py-4">
                      <div className="font-heading text-sm font-semibold text-[#F8FAFC]">
                        {app.company_name}
                      </div>
                      <div className="text-xs text-[#94A3B8]">{app.job_title}</div>
                      {app.notes ? (
                        <p className="mt-1 line-clamp-1 text-[11px] text-[#64748B]">{app.notes}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-4">
                      <select
                        aria-label={`Status for ${app.company_name}`}
                        value={app.status}
                        disabled={updatingId === app.id}
                        onChange={(e) =>
                          void handlePatch(app.id, { status: e.target.value as ApplicationStatus })
                        }
                        className="dark-input h-8 rounded-lg px-2.5 text-xs"
                      >
                        {ALL_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-[#090B14]">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-4 font-mono text-xs text-[#94A3B8]">
                      {app.applied_date || formatRelativeTime(app.created_at)}
                    </td>
                    <td className="px-4 py-4 font-mono text-xs text-[#67E8F9]">
                      {app.follow_up_date || '—'}
                    </td>
                    <td className="px-4 py-4">
                      {app.ats_score_after ? (
                        <Badge variant="verified" className="font-mono">
                          {app.ats_score_before ?? 0}% → {app.ats_score_after ?? 0}%
                        </Badge>
                      ) : (
                        <span className="font-mono text-[11px] text-[#64748B]">External</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button asChild variant="outline" size="sm" className="border-[rgba(99,102,241,0.35)] text-[#C7D2FE]">
                          <Link
                            href={`/interview-prep?company=${encodeURIComponent(
                              app.company_name
                            )}&role=${encodeURIComponent(app.job_title)}${
                              app.job_id ? `&jobId=${encodeURIComponent(app.job_id)}` : ''
                            }`}
                          >
                            <Video className="h-3.5 w-3.5 text-[#A78BFA]" />
                            Mock Interview
                          </Link>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openDetails(app)}>
                          <StickyNote className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        {app.ats_score_after ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void handleOpenPrep(app)}
                            >
                              <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
                              Prep
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void handleRedownload(app)}
                            >
                              <Download className="h-3.5 w-3.5 text-[#22D3EE]" />
                            </Button>
                          </>
                        ) : null}
                        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                          <a
                            href={app.apply_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Open job link"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-[#94A3B8] hover:text-[#FCA5A5]"
                          disabled={deletingId === app.id}
                          onClick={() => void handleDelete(app.id)}
                          aria-label={`Delete ${app.company_name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Archived list shown neatly below Kanban when toggled ON */}
      {view === 'kanban' && showArchived && archivedCount > 0 ? (
        <div className="glass-surface mt-6 rounded-xl p-4">
          <h2 className="mb-3 font-heading text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
            Rejected / Archived ({archivedCount})
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {apps
              .filter((a) => a.status === 'rejected')
              .map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#090B14]/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#CBD5E1]">{app.company_name}</p>
                    <p className="truncate text-[11px] text-[#64748B]">{app.job_title}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handlePatch(app.id, { status: 'saved' })}
                      className="text-[11px] text-[#67E8F9] hover:underline"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(app.id)}
                      className="text-[#64748B] hover:text-[#FCA5A5]"
                      aria-label={`Delete ${app.company_name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      ) : null}

      {/* Add Application Modal */}
      {addOpen && typeof document !== 'undefined' ? createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAddApplication}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface w-full max-w-lg space-y-4 rounded-2xl border border-[rgba(99,102,241,0.4)] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
                Add External Application
              </h2>
              <Button type="button" variant="ghost" size="icon" onClick={() => setAddOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            {addError ? (
              <p className="rounded-lg border border-[#F43F5E]/40 bg-[#4C0519]/40 px-3 py-2 text-xs text-[#FDA4AF]">
                {addError}
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Company Name</Label>
                <Input
                  required
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  placeholder="Razorpay"
                />
              </div>
              <div className="space-y-1">
                <Label>Job Title</Label>
                <Input
                  required
                  value={form.jobTitle}
                  onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                  placeholder="Software Engineer Intern"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>JD / Application Link</Label>
                <Input
                  value={form.applyUrl}
                  onChange={(e) => setForm({ ...form, applyUrl: e.target.value })}
                  placeholder="https://jobs.lever.co/..."
                />
              </div>
              <div className="space-y-1">
                <Label>Stage</Label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as ApplicationStatus })
                  }
                  className="dark-input h-10 w-full rounded-lg px-3 text-xs"
                >
                  {ALL_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#090B14]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Applied Date</Label>
                <Input
                  type="date"
                  value={form.appliedDate}
                  onChange={(e) => setForm({ ...form, appliedDate: e.target.value })}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Follow-up / Interview Date (optional)</Label>
                <Input
                  type="date"
                  value={form.followUpDate}
                  onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Notes (referral contact, OA link, prep topics)</Label>
                <Textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="OA deadline Friday 6 PM..."
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="gradient" size="sm" disabled={addSaving}>
                {addSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save to Tracker
              </Button>
            </div>
          </form>
        </div>,
        document.body
      ) : null}

      {/* Edit Notes / Dates Modal */}
      {editApp && typeof document !== 'undefined' ? createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditApp(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-surface w-full max-w-md space-y-4 rounded-2xl border border-[rgba(34,211,238,0.35)] p-6"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
                  {editApp.company_name}
                </h2>
                <p className="text-xs text-[#94A3B8]">{editApp.job_title}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setEditApp(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Applied Date</Label>
                <Input
                  type="date"
                  value={editAppliedDate}
                  onChange={(e) => setEditAppliedDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Follow-up / Interview</Label>
                <Input
                  type="date"
                  value={editFollowUpDate}
                  onChange={(e) => setEditFollowUpDate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Recruiter email, referral status, OA score, interview notes..."
              />
            </div>
            <div className="flex items-center justify-between pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-[#FCA5A5] hover:bg-[#F43F5E]/15"
                onClick={() => void handleDelete(editApp.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditApp(null)}>
                  Cancel
                </Button>
                <Button variant="gradient" size="sm" disabled={editSaving} onClick={() => void saveDetails()}>
                  {editSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Save Changes
                </Button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      ) : null}

      {/* Role Interview Prep Kit Drawer */}
      {prepApp ? (
        <PrepKitDrawer
          app={prepApp}
          prepKit={prepKit}
          loading={prepLoading}
          lockedMessage={prepLockedMsg}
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
