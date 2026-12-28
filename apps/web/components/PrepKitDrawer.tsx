'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ApplicationRecord,
  InterviewPrepKit,
  InterviewQuestionItem,
} from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type PrepTab = 'intro' | 'project' | 'role' | 'gaps_hr' | 'dm';

interface PrepKitDrawerProps {
  app: ApplicationRecord;
  prepKit: InterviewPrepKit | null;
  loading: boolean;
  lockedMessage: string | null;
  onClose: () => void;
  onPrepKitUpdated: (next: InterviewPrepKit) => void;
}

function difficultyBadgeClass(diff?: string) {
  if (diff === 'Tricky') {
    return 'border-[#FBBF24]/35 bg-[#F59E0B]/15 text-[#FBBF24]';
  }
  if (diff === 'Scenario') {
    return 'border-[#A78BFA]/35 bg-[#7C3AED]/15 text-[#C4B5FD]';
  }
  return 'border-[#34D399]/35 bg-[#10B981]/15 text-[#34D399]';
}

function QuestionCard({ item, index }: { item: InterviewQuestionItem; index: number }) {
  const [open, setOpen] = useState(index < 2);
  return (
    <div className="glass-card overflow-hidden rounded-xl border border-[rgba(255,255,255,0.08)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start justify-between gap-3 p-3.5 text-left hover:bg-white/[0.02]"
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] text-[#64748B]">Q{index + 1}</span>
            {item.difficulty ? (
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase ${difficultyBadgeClass(
                  item.difficulty
                )}`}
              >
                {item.difficulty}
              </span>
            ) : null}
          </div>
          <p className="text-xs font-semibold leading-snug text-[#F8FAFC]">
            {item.question}
          </p>
        </div>
        {open ? (
          <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-[#22D3EE]" />
        ) : (
          <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-[#64748B]" />
        )}
      </button>

      {open ? (
        <div className="space-y-2.5 border-t border-[rgba(255,255,255,0.06)] bg-[rgba(9,11,20,0.45)] p-3.5 text-[11.5px]">
          {item.whatInterviewerTests ? (
            <div>
              <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#22D3EE]">
                What Interviewer Tests
              </p>
              <p className="mt-0.5 leading-relaxed text-[#CBD5E1]">
                {item.whatInterviewerTests}
              </p>
            </div>
          ) : null}
          <div>
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#34D399]">
              Model Answer
            </p>
            <p className="mt-0.5 leading-relaxed text-[#E2E8F0]">
              {item.modelAnswer}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PrepKitDrawer({
  app,
  prepKit,
  loading,
  lockedMessage,
  onClose,
  onPrepKitUpdated,
}: PrepKitDrawerProps) {
  const [tab, setTab] = useState<PrepTab>('intro');
  const [drillingRound, setDrillingRound] = useState<'role' | 'project' | 'hr' | null>(null);
  const [drillError, setDrillError] = useState<string | null>(null);
  const [copiedDm, setCopiedDm] = useState(false);

  // Backward-compatible normalized arrays (handles legacy v1 saved kits smoothly)
  const projectList: InterviewQuestionItem[] =
    prepKit?.projectGrill && prepKit.projectGrill.length > 0
      ? prepKit.projectGrill
      : (prepKit?.projectGrillQuestions ?? []).map((q) => ({
          question: q.question,
          difficulty: 'Tricky',
          whatInterviewerTests: 'Depth of ownership and technical/execution trade-offs.',
          modelAnswer: q.howToAnswer,
        }));

  const roleList: InterviewQuestionItem[] = prepKit?.roleScenarioQuestions ?? [];
  const hrList: InterviewQuestionItem[] = prepKit?.hrBehavioral ?? [];

  const handleDrillMore = async (round: 'role' | 'project' | 'hr') => {
    setDrillingRound(round);
    setDrillError(null);
    const existingQuestions =
      round === 'project'
        ? projectList.map((q) => q.question)
        : round === 'hr'
          ? hrList.map((q) => q.question)
          : roleList.map((q) => q.question);

    try {
      const res = await fetch('/api/applications/prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: app.id,
          mode: 'more',
          round,
          existingQuestions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrillError(data?.error || 'Could not generate extra questions.');
        return;
      }
      if (data?.prepKit) {
        onPrepKitUpdated(data.prepKit as InterviewPrepKit);
      } else if (prepKit && Array.isArray(data?.newQuestions)) {
        const next: InterviewPrepKit = { ...prepKit };
        if (round === 'project') {
          next.projectGrill = [...projectList, ...(data.newQuestions as InterviewQuestionItem[])];
        } else if (round === 'hr') {
          next.hrBehavioral = [...hrList, ...(data.newQuestions as InterviewQuestionItem[])];
        } else {
          next.roleScenarioQuestions = [...roleList, ...(data.newQuestions as InterviewQuestionItem[])];
        }
        onPrepKitUpdated(next);
      }
    } catch {
      setDrillError('Network error generating more questions.');
    } finally {
      setDrillingRound(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-end bg-black/75 backdrop-blur-sm sm:items-stretch"
      onClick={onClose}
    >
      <div
        className="glass-surface flex h-[92vh] w-full max-w-2xl flex-col border-l border-[rgba(99,102,241,0.35)] sm:h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[rgba(255,255,255,0.09)] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="cyan">Indian Fresher Interviewer Playbook</Badge>
                {prepKit?.roleCategory ? (
                  <Badge variant="greenhouse">{prepKit.roleCategory}</Badge>
                ) : null}
              </div>
              <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
                {app.job_title}
              </h2>
              <p className="text-xs text-[#94A3B8]">{app.company_name}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close Prep Kit">
              <X className="h-4 w-4" />
            </Button>
          </div>

          {prepKit && !loading && !lockedMessage ? (
            <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'intro', label: 'Intro & Strategy' },
                  { id: 'project', label: `Project Grill (${projectList.length})` },
                  { id: 'role', label: `Role & Scenario (${roleList.length})` },
                  { id: 'gaps_hr', label: 'Gaps & HR Traps' },
                  { id: 'dm', label: 'Referral DM' },
                ] as Array<{ id: PrepTab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    tab === t.id
                      ? 'bg-[rgba(99,102,241,0.28)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.5)]'
                      : 'bg-white/[0.04] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-[#94A3B8]">
              <Loader2 className="h-6 w-6 animate-spin text-[#22D3EE]" />
              <p>Building your structured multi-round Indian Interviewer Playbook...</p>
              <p className="text-[11px] text-[#64748B]">
                Generating 60s pitch, 5 project grills, 6 domain scenarios &amp; 3 HR traps
              </p>
            </div>
          ) : lockedMessage ? (
            <div className="glass-card space-y-3 rounded-xl border border-[rgba(34,211,238,0.35)] p-6 text-center">
              <Lock className="mx-auto h-7 w-7 text-[#22D3EE]" />
              <h3 className="font-heading text-sm font-bold text-[#F8FAFC]">
                Unlock with Placement Complete (₹599 — 50% OFF ₹1,199)
              </h3>
              <p className="text-[#94A3B8]">{lockedMessage}</p>
              <Button asChild variant="gradient" size="sm">
                <Link href="/pricing">Upgrade to Placement Complete →</Link>
              </Button>
            </div>
          ) : prepKit ? (
            <>
              {drillError ? (
                <div className="pill-trap rounded-lg px-3 py-2 text-[11px]">{drillError}</div>
              ) : null}

              {tab === 'intro' ? (
                <div className="space-y-4">
                  <div className="glass-card space-y-3 rounded-xl p-4">
                    <h3 className="font-heading text-sm font-semibold text-[#F8FAFC]">
                      60-Second Spoken Pitch
                    </h3>
                    {prepKit.introPitch ? (
                      <div className="grid grid-cols-1 gap-2 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(9,11,20,0.55)] p-3 text-[11px]">
                        <p>
                          <strong className="text-[#22D3EE]">1. Hook:</strong>{' '}
                          <span className="text-[#CBD5E1]">{prepKit.introPitch.hook}</span>
                        </p>
                        <p>
                          <strong className="text-[#A78BFA]">2. Real Resume Proof:</strong>{' '}
                          <span className="text-[#CBD5E1]">{prepKit.introPitch.realResumeProof}</span>
                        </p>
                        <p>
                          <strong className="text-[#34D399]">3. Why This Role:</strong>{' '}
                          <span className="text-[#CBD5E1]">{prepKit.introPitch.whyThisRole}</span>
                        </p>
                      </div>
                    ) : null}
                    <p className="leading-relaxed text-[#E2E8F0]">
                      {prepKit.introPitch?.spokenScript || prepKit.sixtySecondPitch}
                    </p>
                  </div>

                  {prepKit.introPitch?.deliveryTips?.length ? (
                    <div className="glass-card space-y-2 rounded-xl p-4">
                      <h3 className="font-heading text-sm font-semibold text-[#FBBF24]">
                        Delivery Tips
                      </h3>
                      <ul className="list-disc space-y-1.5 pl-4 text-[#CBD5E1]">
                        {prepKit.introPitch.deliveryTips.map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {prepKit.questionsToAsk?.length ? (
                    <div className="glass-card space-y-2 rounded-xl p-4">
                      <h3 className="font-heading text-sm font-semibold text-[#22D3EE]">
                        3 Smart Questions to Ask the Interviewer
                      </h3>
                      <ul className="space-y-1.5 text-[#CBD5E1]">
                        {prepKit.questionsToAsk.map((q, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="font-mono text-[#22D3EE]">{i + 1}.</span>
                            <span>{q}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {tab === 'project' ? (
                <div className="space-y-3">
                  {projectList.map((item, idx) => (
                    <QuestionCard key={`proj-${idx}`} item={item} index={idx} />
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled={drillingRound === 'project'}
                    onClick={() => void handleDrillMore('project')}
                  >
                    {drillingRound === 'project' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#22D3EE]" />
                    ) : (
                      <Plus className="h-3.5 w-3.5 text-[#22D3EE]" />
                    )}
                    {drillingRound === 'project'
                      ? 'Generating 5 fresh questions...'
                      : '+ Generate 5 More Questions'}
                  </Button>
                </div>
              ) : null}

              {tab === 'role' ? (
                <div className="space-y-3">
                  {roleList.length === 0 ? (
                    <div className="glass-card rounded-xl p-5 text-center text-[#94A3B8]">
                      Click below to generate 5 fresh domain-specific scenario questions.
                    </div>
                  ) : (
                    roleList.map((item, idx) => (
                      <QuestionCard key={`role-${idx}`} item={item} index={idx} />
                    ))
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled={drillingRound === 'role'}
                    onClick={() => void handleDrillMore('role')}
                  >
                    {drillingRound === 'role' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#22D3EE]" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
                    )}
                    {drillingRound === 'role'
                      ? 'Generating 5 fresh questions...'
                      : '+ Generate 5 More Questions'}
                  </Button>
                </div>
              ) : null}

              {tab === 'gaps_hr' ? (
                <div className="space-y-4">
                  {prepKit.missingSkillDefense.length > 0 ? (
                    <div className="space-y-2">
                      <h3 className="font-heading text-sm font-semibold text-[#FBBF24]">
                        Missing-Skill Interview Defense
                      </h3>
                      {prepKit.missingSkillDefense.map((item, idx) => (
                        <div key={idx} className="glass-card space-y-1.5 rounded-xl p-3.5">
                          <Badge variant="trap" className="font-mono text-[10px]">
                            {item.skill}
                          </Badge>
                          <p className="leading-relaxed text-[#CBD5E1]">
                            {item.defenseScript}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="space-y-2.5">
                    <h3 className="font-heading text-sm font-semibold text-[#A78BFA]">
                      Indian Fresher HR &amp; Behavioral Traps ({hrList.length})
                    </h3>
                    {hrList.map((item, idx) => (
                      <QuestionCard key={`hr-${idx}`} item={item} index={idx} />
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      disabled={drillingRound === 'hr'}
                      onClick={() => void handleDrillMore('hr')}
                    >
                      {drillingRound === 'hr' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#22D3EE]" />
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-[#22D3EE]" />
                      )}
                      {drillingRound === 'hr'
                        ? 'Generating 5 fresh HR traps...'
                        : '+ Generate 5 More Questions'}
                    </Button>
                  </div>
                </div>
              ) : null}

              {tab === 'dm' ? (
                <div className="glass-card space-y-3 rounded-xl p-4">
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
                  <p className="whitespace-pre-wrap leading-relaxed text-[#E2E8F0]">
                    {prepKit.referralDm}
                  </p>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
