'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  Lightbulb,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import type { ProjectUpgradeResult } from '@/lib/career-types';
import { useUnifiedProfile } from '@/components/UnifiedProfileProvider';

export function ProjectBulletUpgrader() {
  const { profile } = useUnifiedProfile();
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [techStack, setTechStack] = useState('');
  const [impact, setImpact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectUpgradeResult | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | 'all' | null>(null);

  const handleLoadFromProfile = () => {
    const first = profile.projects[0];
    if (!first) return;
    setProjectName(first.name);
    setTechStack(first.techStack.join(', '));
    setDescription(first.bullets.join(' '));
  };

  const handleUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/resume/upgrade-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName,
          description,
          techStack,
          impact,
          targetRole: profile.basics.targetRole || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not upgrade project bullets.');
        return;
      }
      setResult(data.result as ProjectUpgradeResult);
    } catch {
      setError('Network error while upgrading project bullets.');
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (key: number | 'all', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(key);
      window.setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Input Form */}
      <form
        onSubmit={handleUpgrade}
        data-testid="project-upgrader-form"
        className="glass-surface space-y-4 rounded-2xl border border-[rgba(255,255,255,0.09)] p-6 lg:col-span-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
              Project Bullet Upgrader
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Turn rough project notes into 3 quantified, ATS-ready resume bullets — zero fake numbers.
            </p>
          </div>
          {profile.projects.length > 0 ? (
            <Button type="button" variant="outline" size="sm" onClick={handleLoadFromProfile}>
              Load Saved Project
            </Button>
          ) : null}
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-[#F43F5E]/40 bg-[#4C0519]/40 px-3 py-2.5 text-xs text-[#FDA4AF]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="pu-name">Project Name</Label>
          <Input
            id="pu-name"
            required
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="e.g., Campus Placement Tracker"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pu-desc">Rough / Weak Description</Label>
          <Textarea
            id="pu-desc"
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Made a website using React and Node where students can track job applications and see deadlines. Used MongoDB to store data and added login."
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pu-stack">Tech Stack (comma separated)</Label>
          <Input
            id="pu-stack"
            value={techStack}
            onChange={(e) => setTechStack(e.target.value)}
            placeholder="React, Node.js, Express, MongoDB, JWT"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pu-impact">Optional Real Impact / Metrics</Label>
          <Input
            id="pu-impact"
            value={impact}
            onChange={(e) => setImpact(e.target.value)}
            placeholder="e.g., Used by 180 classmates; cut lookup time by 40%"
          />
        </div>

        <Button
          type="submit"
          variant="gradient"
          size="lg"
          disabled={loading}
          data-testid="project-upgrade-submit"
          className="w-full"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Upgrading bullets...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Upgrade to 3 ATS Bullets
            </>
          )}
        </Button>
      </form>

      {/* Right Output Panel */}
      <div className="glass-surface rounded-2xl border border-[rgba(99,102,241,0.3)] p-6 lg:col-span-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold text-[#F8FAFC]">
            Upgraded Recruiter-Ready Bullets
          </h3>
          {result ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void copyText(
                  'all',
                  result.bullets.map((b) => `• ${b}`).join('\n')
                )
              }
            >
              {copiedIdx === 'all' ? (
                <Check className="h-3.5 w-3.5 text-[#34D399]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedIdx === 'all' ? 'Copied All!' : 'Copy All'}
            </Button>
          ) : null}
        </div>

        {!result ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-[rgba(255,255,255,0.1)] p-6 text-center">
            <Sparkles className="mb-2 h-7 w-7 text-[#6366F1]/70" />
            <p className="text-xs font-medium text-[#CBD5E1]">
              Enter a project description on the left to generate 3 crisp bullets
            </p>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Uses strong action verbs, real stack keywords, and honest [X%] placeholders where metrics aren&apos;t supplied.
            </p>
          </div>
        ) : (
          <div className="space-y-4" data-testid="project-upgrade-results">
            <div className="space-y-3">
              {result.bullets.map((bullet, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.7)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs leading-relaxed text-[#E2E8F0]">
                      <span className="mr-1.5 font-mono font-bold text-[#22D3EE]">
                        {idx + 1}.
                      </span>
                      {bullet}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={() => void copyText(idx, bullet)}
                      aria-label={`Copy bullet ${idx + 1}`}
                    >
                      {copiedIdx === idx ? (
                        <Check className="h-3.5 w-3.5 text-[#34D399]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {result.keywordsHighlighted.length > 0 ? (
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  ATS Keywords Woven In
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.keywordsHighlighted.map((kw) => (
                    <Badge key={kw} variant="mono" className="text-[10px]">
                      {kw}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex items-start gap-2 rounded-xl border border-[#FBBF24]/30 bg-[#78350F]/25 p-3.5 text-[11px] leading-relaxed text-[#FDE68A]">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
              <span>{result.metricTip}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
