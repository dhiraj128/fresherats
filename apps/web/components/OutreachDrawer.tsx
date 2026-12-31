'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  X,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Mail,
  MessageSquare,
  Loader2,
  AlertCircle,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import type { JobListItem } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  getAllProfileSkills,
  type OutreachResult,
} from '@/lib/career-types';
import { useUnifiedProfile } from '@/components/UnifiedProfileProvider';
import { useAuth } from '@/components/AuthProvider';

interface OutreachDrawerProps {
  job: JobListItem | null;
  onClose: () => void;
}

export function OutreachDrawer({ job, onClose }: OutreachDrawerProps) {
  const { user } = useAuth();
  const { profile } = useUnifiedProfile();
  const [tab, setTab] = useState<'dm' | 'email'>('dm');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outreach, setOutreach] = useState<OutreachResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Quick inline info when signed out or profile incomplete
  const hasSavedBasics = Boolean(
    profile.basics.fullName?.trim() && getAllProfileSkills(profile).length > 0
  );
  const [showInlineForm, setShowInlineForm] = useState(false);
  const [inlineName, setInlineName] = useState('');
  const [inlineCollege, setInlineCollege] = useState('');
  const [inlineSkills, setInlineSkills] = useState('');
  const [inlineProject, setInlineProject] = useState('');

  useEffect(() => {
    if (!job) {
      setOutreach(null);
      setError(null);
      return;
    }
    setInlineName(profile.basics.fullName || '');
    setInlineCollege(profile.education[0]?.institution || '');
    setInlineSkills(getAllProfileSkills(profile).join(', '));
    setInlineProject(profile.projects[0]?.name || '');
    setShowInlineForm(!user || !hasSavedBasics);
    setTab('dm');
    // Auto-generate immediately when drawer opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);

  useEffect(() => {
    if (!job) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [job, onClose]);

  const generate = useCallback(
    async (variationSeed?: string) => {
      if (!job) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/outreach/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jobId: job.id,
            companyName: job.company_name,
            jobTitle: job.title,
            roleCategory: job.role_category,
            applyUrl: job.apply_url,
            variationSeed,
            inlineContext: {
              name: inlineName.trim() || undefined,
              college: inlineCollege.trim() || undefined,
              skills: inlineSkills.trim() || undefined,
              project: inlineProject.trim() || undefined,
              linkedin: profile.basics.linkedin || undefined,
              github: profile.basics.github || undefined,
              portfolio: profile.basics.portfolio || undefined,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error || 'Could not generate outreach messages.');
          return;
        }
        setOutreach(data.outreach as OutreachResult);
      } catch {
        setError('Network error while generating outreach messages.');
      } finally {
        setLoading(false);
      }
    },
    [job, inlineName, inlineCollege, inlineSkills, inlineProject, profile.basics]
  );

  useEffect(() => {
    if (!job) return;
    void generate();
    // Only auto-trigger once per job opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (!job || typeof document === 'undefined') return null;

  const recipientEmail =
    outreach?.extractedEmails[0] || outreach?.suggestedEmails[0] || '';
  const gmailComposeUrl = outreach
    ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipientEmail)}&su=${encodeURIComponent(
        outreach.emailSubject
      )}&body=${encodeURIComponent(outreach.emailBody)}`
    : '#';
  const mailtoUrl = outreach
    ? `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
        outreach.emailSubject
      )}&body=${encodeURIComponent(outreach.emailBody)}`
    : '#';

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Outreach — ${job.title} @ ${job.company_name}`}
      data-testid="outreach-drawer"
      onClick={onClose}
    >
      <aside
        className="glass-surface flex h-full w-full max-w-xl flex-col border-l border-[rgba(99,102,241,0.4)] bg-[#0B0F1D]/95 shadow-[-24px_0_60px_-10px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[rgba(255,255,255,0.09)] px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(34,211,238,0.3)] bg-[#06B6D4]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#67E8F9]">
              <Sparkles className="h-3 w-3" />
              AI Outreach Assistant
            </div>
            <h2 className="mt-1.5 truncate font-heading text-base font-bold text-[#F8FAFC] sm:text-lg">
              Outreach — {job.title} @ {job.company_name}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {job.role_category} • {job.location}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close outreach drawer">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Tab Bar */}
        <div className="flex gap-1.5 border-b border-[rgba(255,255,255,0.08)] px-5 py-3">
          <button
            type="button"
            onClick={() => setTab('dm')}
            data-testid="outreach-tab-dm"
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              tab === 'dm'
                ? 'border-[rgba(99,102,241,0.55)] bg-[rgba(99,102,241,0.18)] text-[#F8FAFC]'
                : 'border-[rgba(255,255,255,0.08)] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#A78BFA]" />
            LinkedIn Referral DM
          </button>
          <button
            type="button"
            onClick={() => setTab('email')}
            data-testid="outreach-tab-email"
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              tab === 'email'
                ? 'border-[rgba(34,211,238,0.5)] bg-[#06B6D4]/15 text-[#F8FAFC]'
                : 'border-[rgba(255,255,255,0.08)] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Mail className="h-3.5 w-3.5 text-[#22D3EE]" />
            Cold Recruiter Email
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Quick Inline Profile Prompt if signed out / incomplete */}
          <div className="rounded-xl border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#CBD5E1]">
                <UserCheck className="h-3.5 w-3.5 text-[#34D399]" />
                {hasSavedBasics
                  ? `Using Saved Profile: ${profile.basics.fullName}`
                  : 'Quick Personalization Details'}
              </span>
              <div className="flex items-center gap-2">
                {!hasSavedBasics ? (
                  <Link href="/extension" className="text-[10px] text-[#22D3EE] hover:underline">
                    Save once →
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => setShowInlineForm((v) => !v)}
                  className="text-[10px] font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  {showInlineForm ? 'Hide' : 'Edit inline'}
                </button>
              </div>
            </div>

            {showInlineForm ? (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[10px]">Your Name</Label>
                  <Input
                    className="h-8 text-xs"
                    value={inlineName}
                    onChange={(e) => setInlineName(e.target.value)}
                    placeholder="Aarav Sharma"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">College</Label>
                  <Input
                    className="h-8 text-xs"
                    value={inlineCollege}
                    onChange={(e) => setInlineCollege(e.target.value)}
                    placeholder="NIT / VIT / College"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">Top Skills</Label>
                  <Input
                    className="h-8 text-xs"
                    value={inlineSkills}
                    onChange={(e) => setInlineSkills(e.target.value)}
                    placeholder="React, Node.js, SQL"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">Best Matching Project</Label>
                  <Input
                    className="h-8 text-xs"
                    value={inlineProject}
                    onChange={(e) => setInlineProject(e.target.value)}
                    placeholder="Project name"
                  />
                </div>
              </div>
            ) : null}
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#F43F5E]/40 bg-[#4C0519]/40 p-3.5 text-xs text-[#FDA4AF]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => void generate()}
                  className="mt-1.5 font-semibold underline hover:text-white"
                >
                  Retry generation
                </button>
              </div>
            </div>
          ) : null}

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.5)] py-14 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#22D3EE]" />
              <p className="text-xs font-medium text-[#CBD5E1]">
                Drafting personalized outreach from the JD &amp; your profile...
              </p>
            </div>
          ) : outreach ? (
            tab === 'dm' ? (
              <div className="space-y-4">
                {/* Alumni Referral DM */}
                <div className="rounded-xl border border-[rgba(99,102,241,0.35)] bg-[rgba(15,19,34,0.85)] p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#F8FAFC]">
                      Alumni Referral DM
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => void copyText('alumni', outreach.alumniDm)}
                      >
                        {copiedKey === 'alumni' ? (
                          <Check className="h-3 w-3 text-[#34D399]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedKey === 'alumni' ? 'Copied' : 'Copy'}
                      </Button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#CBD5E1]">
                    {outreach.alumniDm}
                  </p>
                  <a
                    href={outreach.linkedinAlumniUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[rgba(99,102,241,0.4)] bg-[rgba(99,102,241,0.12)] px-3 py-1.5 text-[11px] font-medium text-[#C7D2FE] hover:bg-[rgba(99,102,241,0.22)]"
                  >
                    Find Alumni at {job.company_name} on LinkedIn
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                {/* Employee / Team Member DM */}
                <div className="rounded-xl border border-[rgba(34,211,238,0.3)] bg-[rgba(15,19,34,0.85)] p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#F8FAFC]">
                      Employee / Team Member DM
                    </h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => void copyText('employee', outreach.employeeDm)}
                    >
                      {copiedKey === 'employee' ? (
                        <Check className="h-3 w-3 text-[#34D399]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedKey === 'employee' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#CBD5E1]">
                    {outreach.employeeDm}
                  </p>
                  <a
                    href={outreach.linkedinEmployeeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[rgba(34,211,238,0.35)] bg-[#06B6D4]/10 px-3 py-1.5 text-[11px] font-medium text-[#67E8F9] hover:bg-[#06B6D4]/20"
                  >
                    Find Employees at {job.company_name} on LinkedIn
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Extracted vs Suggested Recruiter Emails */}
                <div className="rounded-xl border border-[rgba(255,255,255,0.09)] bg-[rgba(15,19,34,0.85)] p-4">
                  {outreach.extractedEmails.length > 0 ? (
                    <>
                      <p className="text-[11px] font-semibold text-[#34D399]">
                        Hiring Email Found in JD
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {outreach.extractedEmails.map((em) => (
                          <span
                            key={em}
                            className="rounded-md border border-[#34D399]/35 bg-[#10B981]/15 px-2.5 py-1 font-mono text-[11px] text-[#6EE7B7]"
                          >
                            {em}
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-[11px] font-semibold text-[#FBBF24]">
                        Suggested Company Hiring Alias — verify on LinkedIn
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {outreach.suggestedEmails.map((em) => (
                          <span
                            key={em}
                            className="rounded-md border border-[#FBBF24]/30 bg-[#78350F]/30 px-2.5 py-1 font-mono text-[11px] text-[#FDE68A]"
                          >
                            {em}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Subject + Body */}
                <div className="rounded-xl border border-[rgba(34,211,238,0.3)] bg-[rgba(15,19,34,0.85)] p-4 space-y-3">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Subject Line
                    </span>
                    <p className="mt-1 rounded-lg border border-[rgba(255,255,255,0.07)] bg-[#090B14]/70 px-3 py-2 text-xs font-semibold text-[#F8FAFC]">
                      {outreach.emailSubject}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Email Body
                    </span>
                    <p className="mt-1 whitespace-pre-wrap rounded-lg border border-[rgba(255,255,255,0.07)] bg-[#090B14]/70 px-3 py-3 text-xs leading-relaxed text-[#CBD5E1]">
                      {outreach.emailBody}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="gradient"
                      size="sm"
                      onClick={() =>
                        void copyText(
                          'fullEmail',
                          `Subject: ${outreach.emailSubject}\n\n${outreach.emailBody}`
                        )
                      }
                    >
                      {copiedKey === 'fullEmail' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === 'fullEmail' ? 'Copied!' : 'Copy Subject + Body'}
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={gmailComposeUrl} target="_blank" rel="noopener noreferrer">
                        Open in Gmail
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={mailtoUrl}>
                        <Mail className="h-3.5 w-3.5" />
                        Email App
                      </a>
                    </Button>
                  </div>
                </div>

                <a
                  href={outreach.linkedinRecruiterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(99,102,241,0.4)] bg-[rgba(99,102,241,0.12)] px-3 py-2 text-xs font-medium text-[#C7D2FE] hover:bg-[rgba(99,102,241,0.22)]"
                >
                  Find Recruiters at {job.company_name} on LinkedIn
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )
          ) : null}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(255,255,255,0.09)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => void generate(`refresh-${Date.now()}`)}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Regenerate
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-[rgba(99,102,241,0.4)] text-[#C7D2FE] hover:bg-[rgba(99,102,241,0.18)]"
            >
              <Link
                data-testid="outreach-mock-interview-link"
                href={`/interview-prep?company=${encodeURIComponent(
                  job.company_name
                )}&role=${encodeURIComponent(job.title)}&jobId=${encodeURIComponent(job.id)}`}
              >
                <Video className="h-3.5 w-3.5 text-[#A78BFA]" />
                Mock Interview
              </Link>
            </Button>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href={`/tailor/${job.id}`}>Tailor Resume →</Link>
          </Button>
        </div>
      </aside>
    </div>,
    document.body
  );
}
