'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  X,
  MapPin,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Clock,
} from 'lucide-react';
import { ATS_DISPLAY_META, type Job, type JobListItem } from '@fresher-ats/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatRelativeTime, getCompanyInitials } from '@/lib/utils';

interface JobPreviewModalProps {
  job: JobListItem | null;
  onClose: () => void;
}

export function JobPreviewModal({ job, onClose }: JobPreviewModalProps) {
  const [fullJob, setFullJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!job) {
      setFullJob(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(`/api/jobs/${encodeURIComponent(job.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.job) setFullJob(data.job as Job);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [job]);

  useEffect(() => {
    if (!job) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [job, onClose]);

  if (!job) return null;

  const atsMeta = ATS_DISPLAY_META[job.ats_type] ?? ATS_DISPLAY_META.greenhouse;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${job.title} at ${job.company_name}`}
      onClick={onClose}
    >
      <div
        className="glass-surface flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[rgba(99,102,241,0.35)] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[rgba(255,255,255,0.09)] p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.09)] bg-[#090B14] font-heading text-sm font-bold text-[#F8FAFC]">
              {getCompanyInitials(job.company_name)}
            </div>
            <div>
              <h2 className="font-heading text-base font-bold text-[#F8FAFC] sm:text-lg">
                {job.title}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
                <span className="font-semibold text-[#CBD5E1]">{job.company_name}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {job.location}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <Clock className="h-3 w-3" /> {formatRelativeTime(job.posted_at)}
                </span>
              </div>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close preview">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              style={{
                color: atsMeta.color,
                backgroundColor: atsMeta.bg,
                borderColor: atsMeta.border,
              }}
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
            >
              Direct: {atsMeta.label}
            </span>
            {job.is_true_fresher ? (
              <Badge variant="verified">
                <CheckCircle2 className="h-3 w-3" /> Verified 0-Yr Friendly
              </Badge>
            ) : (
              <Badge variant="trap">
                <AlertTriangle className="h-3 w-3" /> JD Mentions 2+ Yrs / Trap
              </Badge>
            )}
            <Badge variant="default">{job.role_category}</Badge>
          </div>

          {!job.is_true_fresher && job.trap_reason ? (
            <div className="pill-trap rounded-lg px-3.5 py-2.5 text-xs">
              <strong>Trap Alert:</strong> {job.trap_reason}
            </div>
          ) : null}

          {(job.extracted_skills || []).length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Extracted Key Skills
              </p>
              <div className="flex flex-wrap gap-1.5">
                {job.extracted_skills.map((s) => (
                  <Badge key={s} variant="mono">
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Full Job Description
            </p>
            {loading ? (
              <div className="flex items-center gap-2 py-8 text-xs text-[#94A3B8]">
                <Loader2 className="h-4 w-4 animate-spin text-[#6366F1]" />
                Fetching job description on demand (egress-safe)...
              </div>
            ) : (
              <div className="whitespace-pre-wrap rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.65)] p-4 text-xs leading-relaxed text-[#CBD5E1]">
                {fullJob?.jd_text ||
                  'Full description unavailable locally. Click Apply Direct to inspect the company careers page.'}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="grid grid-cols-2 gap-3 border-t border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.8)] p-4">
          <Button asChild variant="gradient" size="default" className="w-full">
            <Link href={`/tailor/${job.id}`}>
              <Sparkles className="h-4 w-4" />
              Tailor Resume
            </Link>
          </Button>
          <Button asChild variant="outline" size="default" className="w-full">
            <a href={job.apply_url} target="_blank" rel="noopener noreferrer">
              Apply Direct
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
