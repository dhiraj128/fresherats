'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface HealthPayload {
  overall: 'PASS' | 'FAIL';
  checkedAt: string;
  checks: Record<string, { status: 'PASS' | 'FAIL' | 'WARN'; detail: string }>;
}

const LABELS: Record<string, string> = {
  supabaseDb: 'Supabase PostgreSQL & Verified Jobs',
  googleOAuth: 'Supabase Google OAuth Provider',
  geminiApi: 'Gemini API Live Ping',
  extensionId: 'Chrome Extension ID Format',
  razorpay: 'Razorpay Checkout Configuration',
  extensionZip: 'Downloadable Extension Package (.zip)',
};

export default function StatusPage() {
  const [data, setData] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json: HealthPayload) => setData(json))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="relative z-10 mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F8FAFC]">
            System Health Diagnostics
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Live probes against Supabase, Google OAuth, Gemini API, Extension ID, and Razorpay.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Re-run Checks
        </Button>
      </div>

      {data ? (
        <div className="space-y-3">
          {Object.entries(data.checks).map(([key, check]) => (
            <div
              key={key}
              className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
            >
              <div className="flex items-start gap-3">
                {check.status === 'PASS' ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#34D399]" />
                ) : check.status === 'WARN' ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FBBF24]" />
                ) : (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                )}
                <div>
                  <h2 className="text-sm font-semibold text-[#F8FAFC]">
                    {LABELS[key] || key}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">{check.detail}</p>
                </div>
              </div>
              <Badge
                variant={
                  check.status === 'PASS'
                    ? 'verified'
                    : check.status === 'WARN'
                      ? 'trap'
                      : 'default'
                }
                className="font-mono"
              >
                {check.status}
              </Badge>
            </div>
          ))}
          <p className="pt-2 text-right font-mono text-[11px] text-[#64748B]">
            Last checked: {new Date(data.checkedAt).toLocaleString()}
          </p>
        </div>
      ) : (
        <div className="glass-surface flex items-center justify-center rounded-xl py-16 text-xs text-[#94A3B8]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#6366F1]" /> Running live diagnostics...
        </div>
      )}
    </div>
  );
}
