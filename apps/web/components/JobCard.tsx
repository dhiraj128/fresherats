'use client';

import React from 'react';
import Link from 'next/link';
import {
  MapPin,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Share2,
  Send,
} from 'lucide-react';
import { ATS_DISPLAY_META, type JobListItem } from '@fresher-ats/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatRelativeTime, getCompanyInitials } from '@/lib/utils';

function isNewJob(postedAt: string | null, lastSeenAt: string): boolean {
  const ref = postedAt || lastSeenAt;
  if (!ref) return false;
  return Date.now() - new Date(ref).getTime() <= 24 * 3600 * 1000;
}

interface JobCardProps {
  job: JobListItem;
  onPreview: (job: JobListItem) => void;
  onOutreach?: (job: JobListItem) => void;
  onApplyDirect?: (job: JobListItem) => void;
}

export function JobCard({ job, onPreview, onOutreach, onApplyDirect }: JobCardProps) {
  const atsMeta = ATS_DISPLAY_META[job.ats_type] ?? ATS_DISPLAY_META.greenhouse;
  const topSkills = (job.extracted_skills || []).slice(0, 4);
  const fresh = isNewJob(job.posted_at, job.last_seen_at);

  return (
    <article className="glass-card flex flex-col justify-between gap-4 rounded-xl p-4 sm:p-5">
      {/* Row 1: Logo / Clickable Title / Location */}
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.85)] font-heading text-sm font-bold text-[#F8FAFC]">
          {getCompanyInitials(job.company_name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onPreview(job)}
              className="truncate text-left font-heading text-[15px] font-semibold text-[#F8FAFC] transition-colors hover:text-[#22D3EE]"
              title="Preview full job description"
            >
              {job.title}
            </button>
            {fresh ? (
              <span className="shrink-0 rounded-full border border-[#22D3EE]/50 bg-[#06B6D4]/20 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#67E8F9] shadow-[0_0_12px_rgba(34,211,238,0.35)]">
                New
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#94A3B8]">
            <span className="font-medium text-[#CBD5E1]">{job.company_name}</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#64748B]" />
              <span className="line-clamp-1">{job.location}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Distinct Neon-Tinted Direct ATS + Verification Badges */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          style={{
            color: atsMeta.color,
            backgroundColor: atsMeta.bg,
            borderColor: atsMeta.border,
          }}
          className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-4"
        >
          Direct: {atsMeta.label}
        </span>
        {job.is_true_fresher ? (
          <Badge variant="verified">
            <CheckCircle2 className="h-3 w-3" />
            Verified 0-Yr Friendly
          </Badge>
        ) : (
          <Badge variant="trap" title={job.trap_reason ?? 'Requires 2+ years'}>
            <AlertTriangle className="h-3 w-3" />
            JD Mentions 2+ Yrs
          </Badge>
        )}
        <Badge variant="default">{job.role_category}</Badge>
      </div>

      {/* Row 3: Up to 4 mono skill chips + timestamp */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {topSkills.length > 0 ? (
            topSkills.map((skill) => (
              <Badge key={skill} variant="mono" className="rounded-md px-2 py-0.5 text-[10px]">
                {skill}
              </Badge>
            ))
          ) : (
            <span className="font-mono text-[10px] text-[#64748B]">Click title to view JD</span>
          )}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-[#64748B]">
          <Clock className="h-3 w-3" />
          {formatRelativeTime(job.posted_at)}
        </span>
      </div>

      {/* Optional trap reason when user toggled Hide 2+ Yr Traps OFF */}
      {!job.is_true_fresher && job.trap_reason ? (
        <p className="rounded-md border border-[#FBBF24]/25 bg-[#78350F]/25 px-2.5 py-1.5 text-[11px] text-[#FBBF24]">
          {job.trap_reason}
        </p>
      ) : null}

      {/* Row 4: Tailor Resume + Apply Direct + Outreach + Share on WhatsApp */}
      <div className="flex flex-wrap items-center gap-2 pt-1 sm:flex-nowrap">
        <Button asChild variant="gradient" size="sm" className="h-9 flex-1 whitespace-nowrap">
          <Link href={`/tailor/${job.id}`}>
            <Sparkles className="h-3.5 w-3.5" />
            Tailor Resume
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-9 flex-1 whitespace-nowrap">
          <a
            href={job.apply_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onApplyDirect?.(job)}
          >
            Apply Direct
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </Button>
        {onOutreach ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid={`job-outreach-btn-${job.id}`}
            onClick={() => onOutreach(job)}
            className="h-9 shrink-0 whitespace-nowrap border-[rgba(34,211,238,0.35)] px-2.5 text-[#67E8F9] hover:border-[#22D3EE]/70 hover:bg-[#06B6D4]/15"
            title="Generate LinkedIn Referral DM & Cold Recruiter Email"
          >
            <Send className="h-3.5 w-3.5" />
            Outreach
          </Button>
        ) : null}
        <Button
          asChild
          variant="outline"
          size="icon"
          className="h-9 w-9 shrink-0 border-[#34D399]/30 text-[#34D399] hover:border-[#34D399]/60 hover:bg-[#064E3B]/40"
        >
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `🚨 Fresher Opening: ${job.title} at ${job.company_name} (${job.location}) — Direct ${atsMeta.label} link: ${job.apply_url}`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Share ${job.title} on WhatsApp`}
            title="Share on WhatsApp"
          >
            <Share2 className="h-3.5 w-3.5" />
          </a>
        </Button>
      </div>
    </article>
  );
}

export function JobCardSkeleton() {
  return (
    <div className="glass-surface animate-pulse space-y-4 rounded-xl p-5">
      <div className="flex items-start gap-3">
        <div className="h-11 w-11 rounded-lg bg-[rgba(255,255,255,0.06)]" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 rounded bg-[rgba(255,255,255,0.08)]" />
          <div className="h-3 w-1/2 rounded bg-[rgba(255,255,255,0.05)]" />
        </div>
      </div>
      <div className="flex gap-2">
        <div className="h-5 w-24 rounded-full bg-[rgba(255,255,255,0.06)]" />
        <div className="h-5 w-32 rounded-full bg-[rgba(255,255,255,0.05)]" />
      </div>
      <div className="flex gap-1.5">
        <div className="h-5 w-16 rounded bg-[rgba(255,255,255,0.05)]" />
        <div className="h-5 w-14 rounded bg-[rgba(255,255,255,0.05)]" />
        <div className="h-5 w-18 rounded bg-[rgba(255,255,255,0.05)]" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="h-9 rounded-lg bg-[rgba(99,102,241,0.18)]" />
        <div className="h-9 rounded-lg bg-[rgba(255,255,255,0.06)]" />
      </div>
    </div>
  );
}
