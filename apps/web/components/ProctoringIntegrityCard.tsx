'use client';

import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  Eye,
  MonitorOff,
  ClipboardX,
  Users,
  Maximize2,
  Camera,
} from 'lucide-react';
import type { ProctoringReport } from '@/lib/career-types';
import { Badge } from '@/components/ui/badge';

export function ProctoringIntegrityCard({ report }: { report: ProctoringReport }) {
  const isClean = report.integrity_status === 'Verified Clean';
  const isWarning = report.integrity_status === 'Minor Warnings';

  const borderCls = isClean
    ? 'border-[#34D399]/35 bg-[#064E3B]/15'
    : isWarning
      ? 'border-[#FBBF24]/35 bg-[#78350F]/15'
      : 'border-[#F43F5E]/40 bg-[#4C0519]/20';

  const scoreCls = isClean
    ? 'text-[#34D399]'
    : isWarning
      ? 'text-[#FBBF24]'
      : 'text-[#FDA4AF]';

  const Icon = isClean ? ShieldCheck : isWarning ? ShieldAlert : ShieldX;

  const counters = [
    {
      label: 'Tab Switches',
      value: report.tab_switches,
      icon: <MonitorOff className="h-3.5 w-3.5 text-[#A78BFA]" />,
    },
    {
      label: 'Fullscreen Exits',
      value: report.fullscreen_exits,
      icon: <Maximize2 className="h-3.5 w-3.5 text-[#22D3EE]" />,
    },
    {
      label: 'Paste Attempts',
      value: report.paste_attempts,
      icon: <ClipboardX className="h-3.5 w-3.5 text-[#FBBF24]" />,
    },
    {
      label: 'Look-Away Events',
      value: report.look_away_events,
      icon: <Eye className="h-3.5 w-3.5 text-[#67E8F9]" />,
    },
    {
      label: 'Face Missing',
      value: report.face_missing_events,
      icon: <Camera className="h-3.5 w-3.5 text-[#FCA5A5]" />,
    },
    {
      label: 'Multiple Faces',
      value: report.multi_face_events,
      icon: <Users className="h-3.5 w-3.5 text-[#F43F5E]" />,
    },
  ];

  const visionLabel =
    report.vision_mode === 'mediapipe'
      ? 'On-Device AI Face & Gaze Tracking (MediaPipe)'
      : report.vision_mode === 'browser_face_detector'
        ? 'On-Device Browser Face Detection'
        : 'Live Camera Stream & Focus Telemetry';

  return (
    <div
      data-testid="proctoring-integrity-card"
      className={`glass-surface rounded-2xl border p-5 sm:p-6 ${borderCls}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[rgba(9,11,20,0.7)]">
            <Icon className={`h-5 w-5 ${scoreCls}`} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-base font-bold text-[#F8FAFC]">
                Interview Integrity &amp; Camera Presence
              </h3>
              <Badge
                variant={isClean ? 'verified' : isWarning ? 'mono' : 'trap'}
                className="font-mono text-[10px]"
              >
                {report.integrity_status}
              </Badge>
            </div>
            <p className="mt-0.5 text-[11px] text-[#94A3B8]">
              {visionLabel} • Zero video uploaded to any server
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Integrity Score
          </p>
          <p className={`font-mono text-3xl font-extrabold ${scoreCls}`}>
            {report.integrity_score}
            <span className="text-sm text-[#64748B]">%</span>
          </p>
        </div>
      </div>

      {/* 6 Counters */}
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {counters.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.65)] p-3"
          >
            <div className="flex items-center justify-between">
              {c.icon}
              <span
                className={`font-mono text-lg font-bold ${
                  c.value === 0 ? 'text-[#34D399]' : 'text-[#FDE68A]'
                }`}
              >
                {c.value}
              </span>
            </div>
            <p className="mt-1.5 text-[10px] font-medium text-[#94A3B8]">
              {c.label}
            </p>
          </div>
        ))}
      </div>

      {/* Timestamped Event Log */}
      {report.events.length > 0 ? (
        <div className="mt-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.55)] p-3.5">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Logged Proctoring Events ({report.events.length})
          </p>
          <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
            {report.events.map((ev, i) => (
              <div
                key={`${ev.type}-${ev.timestamp}-${i}`}
                className="flex items-center justify-between gap-2 text-[11px]"
              >
                <span className="text-[#E2E8F0]">
                  <span className="mr-2 font-mono text-[10px] text-[#64748B]">
                    {new Date(ev.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                  {ev.label}
                </span>
                <span className="shrink-0 font-mono text-[10px] font-semibold text-[#FDA4AF]">
                  -{ev.penalty}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-[#34D399]/25 bg-[#064E3B]/15 px-3 py-2 text-[11px] text-[#6EE7B7]">
          Clean session — no tab switches, fullscreen exits, paste attempts, or presence flags detected.
        </p>
      )}
    </div>
  );
}
