'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  UploadCloud,
  Sparkles,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  ArrowRight,
  FileText,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import type { LinkedInOptimizeResult } from '@/lib/career-types';
import { useUnifiedProfile } from '@/components/UnifiedProfileProvider';

export function LinkedInOptimizer() {
  const { profile } = useUnifiedProfile();
  const [mode, setMode] = useState<'paste' | 'pdf'>('paste');
  const [targetRole, setTargetRole] = useState(profile.basics.targetRole || '');
  const [headline, setHeadline] = useState('');
  const [about, setAbout] = useState('');
  const [experience, setExperience] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LinkedInOptimizeResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!targetRole && profile.basics.targetRole) {
      setTargetRole(profile.basics.targetRole);
    }
  }, [profile.basics.targetRole, targetRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let res: Response;
      if (mode === 'pdf') {
        if (!pdfFile) {
          setError('Please select your LinkedIn "Save to PDF" export file first.');
          setLoading(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', pdfFile);
        fd.append('targetRole', targetRole.trim() || 'Software Engineer');
        res = await fetch('/api/linkedin/optimize', {
          method: 'POST',
          body: fd,
        });
      } else {
        res = await fetch('/api/linkedin/optimize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            headline,
            about,
            experience,
            targetRole: targetRole.trim() || 'Software Engineer',
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not optimize LinkedIn profile.');
        return;
      }
      setResult(data.result as LinkedInOptimizeResult);
    } catch {
      setError('Network error while optimizing LinkedIn profile.');
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Input Column */}
      <form
        onSubmit={handleSubmit}
        data-testid="linkedin-optimizer-form"
        className="glass-surface space-y-4 rounded-2xl border border-[rgba(255,255,255,0.09)] p-6 lg:col-span-5"
      >
        <div>
          <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
            LinkedIn Profile Optimizer
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Upload LinkedIn&apos;s &ldquo;Save to PDF&rdquo; export or paste your sections for a real recruiter-search rewrite.
          </p>
        </div>

        {/* Input Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)] p-1">
          <button
            type="button"
            onClick={() => setMode('paste')}
            data-testid="li-mode-paste"
            className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
              mode === 'paste'
                ? 'bg-[rgba(99,102,241,0.22)] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Paste Profile Text
          </button>
          <button
            type="button"
            onClick={() => setMode('pdf')}
            data-testid="li-mode-pdf"
            className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
              mode === 'pdf'
                ? 'bg-[rgba(34,211,238,0.18)] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Upload LinkedIn PDF
          </button>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="li-target-role">Target Role</Label>
          <Input
            id="li-target-role"
            required
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Software Engineer Intern / Data Analyst"
          />
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-[#F43F5E]/40 bg-[#4C0519]/40 px-3 py-2.5 text-xs text-[#FDA4AF]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {mode === 'pdf' ? (
          <div
            onClick={() => fileRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click();
            }}
            className="cursor-pointer rounded-xl border-2 border-dashed border-[rgba(34,211,238,0.4)] bg-[rgba(9,11,20,0.6)] p-6 text-center transition-colors hover:border-[#22D3EE]"
          >
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
            />
            {pdfFile ? (
              <div className="flex flex-col items-center gap-1.5">
                <FileText className="h-7 w-7 text-[#34D399]" />
                <p className="text-xs font-semibold text-[#F8FAFC]">{pdfFile.name}</p>
                <p className="font-mono text-[10px] text-[#94A3B8]">
                  {(pdfFile.size / 1024).toFixed(1)} KB — click to replace
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <UploadCloud className="h-7 w-7 text-[#22D3EE]" />
                <p className="text-xs font-semibold text-[#F8FAFC]">
                  Upload LinkedIn &ldquo;Save to PDF&rdquo; Export
                </p>
                <p className="text-[11px] text-[#64748B]">
                  On LinkedIn: Profile → More → Save to PDF (Max 5 MB)
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="li-headline">Current Headline</Label>
              <Input
                id="li-headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Student at NIT | Seeking opportunities"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="li-about">About Section</Label>
              <Textarea
                id="li-about"
                rows={4}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="I am a passionate coder looking for an internship in web development..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="li-exp">Experience / Projects Summary</Label>
              <Textarea
                id="li-exp"
                rows={3}
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="Built an e-commerce app using React, Node.js, and MongoDB..."
              />
            </div>
          </>
        )}

        <Button
          type="submit"
          variant="gradient"
          size="lg"
          disabled={loading}
          data-testid="linkedin-optimize-submit"
          className="w-full"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing LinkedIn profile...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Optimize LinkedIn Profile
            </>
          )}
        </Button>
      </form>

      {/* Right Structured Results */}
      <div className="glass-surface rounded-2xl border border-[rgba(99,102,241,0.3)] p-6 lg:col-span-7">
        {!result ? (
          <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-[rgba(255,255,255,0.1)] p-6 text-center">
            <Sparkles className="mb-2 h-8 w-8 text-[#22D3EE]/70" />
            <p className="text-sm font-semibold text-[#F8FAFC]">
              Recruiter-Ready LinkedIn Rewrite
            </p>
            <p className="mt-1 max-w-sm text-xs text-[#94A3B8]">
              Get Before vs. After scores (0–100), a keyword-rich Headline, a natural About rewrite, missing high-impact keywords, and 3 quick wins.
            </p>
          </div>
        ) : (
          <div className="space-y-5" data-testid="linkedin-optimize-results">
            {/* Before vs After Score Banner */}
            <div className="rounded-xl border border-[#34D399]/35 bg-[linear-gradient(120deg,rgba(79,70,229,0.18),rgba(16,185,129,0.15))] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="text-center">
                    <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">
                      Before
                    </span>
                    <span className="font-mono text-2xl font-extrabold text-[#FBBF24]">
                      {result.scoreBefore}
                    </span>
                  </div>
                  <ArrowRight className="h-5 w-5 text-[#22D3EE]" />
                  <div className="text-center">
                    <span className="block font-mono text-[10px] uppercase text-[#34D399]">
                      After
                    </span>
                    <span className="font-mono text-3xl font-extrabold text-[#34D399]">
                      {result.scoreAfter}
                    </span>
                  </div>
                </div>
                <Badge variant="verified" className="font-mono">
                  +{result.scoreAfter - result.scoreBefore} pts uplift
                </Badge>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 text-[11px] text-[#CBD5E1] sm:grid-cols-2">
                <p>
                  <strong className="text-[#FBBF24]">Gap Diagnosis:</strong>{' '}
                  {result.scoreBeforeReason}
                </p>
                <p>
                  <strong className="text-[#34D399]">Why It Works:</strong>{' '}
                  {result.scoreAfterReason}
                </p>
              </div>
            </div>

            {/* Optimized Headline */}
            <div className="rounded-xl border border-[rgba(99,102,241,0.35)] bg-[rgba(9,11,20,0.65)] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                  Optimized Recruiter-Searchable Headline
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => void copyText('headline', result.optimizedHeadline)}
                >
                  {copiedKey === 'headline' ? (
                    <Check className="h-3 w-3 text-[#34D399]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedKey === 'headline' ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <p className="text-sm font-semibold leading-snug text-[#F8FAFC]">
                {result.optimizedHeadline}
              </p>
            </div>

            {/* Rewritten About */}
            <div className="rounded-xl border border-[rgba(34,211,238,0.3)] bg-[rgba(9,11,20,0.65)] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#67E8F9]">
                  Rewritten About Section
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => void copyText('about', result.rewrittenAbout)}
                >
                  {copiedKey === 'about' ? (
                    <Check className="h-3 w-3 text-[#34D399]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedKey === 'about' ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#CBD5E1]">
                {result.rewrittenAbout}
              </p>
            </div>

            {/* Missing Keywords */}
            {result.missingKeywords.length > 0 ? (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Missing High-Impact Keywords &amp; Skills to Add
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.missingKeywords.map((kw) => (
                    <Badge key={kw} variant="trap" className="text-[11px]">
                      + {kw}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {/* 3 Quick Wins */}
            {result.quickWins.length > 0 ? (
              <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(15,19,34,0.8)] p-4">
                <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#34D399]">
                  <Zap className="h-3.5 w-3.5" /> 3 Actionable Quick Wins
                </p>
                <ul className="space-y-2 text-xs text-[#CBD5E1]">
                  {result.quickWins.map((win, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#10B981]/20 font-mono text-[10px] font-bold text-[#34D399]">
                        {idx + 1}
                      </span>
                      <span>{win}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
