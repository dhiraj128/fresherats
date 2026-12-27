'use client';

import React, { useState } from 'react';
import { Gift, Copy, Check, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/AuthProvider';

export function ReferralCard() {
  const { user, referralCode, totalReferrals, signInWithGoogle, isConfigured } = useAuth();
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  const code = referralCode || 'FA-INVITE';
  const referralUrl = `${origin}/?ref=${encodeURIComponent(code)}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(referralUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const whatsappText = encodeURIComponent(
    `I'm using FresherATS to apply directly to verified India fresher roles (zero 2+ yr traps) and tailor 1-page ATS resumes. Sign up with my link and we both get +3 free AI tailored resumes! ${referralUrl}`
  );

  return (
    <div className="glass-card rounded-2xl border border-[rgba(99,102,241,0.35)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl brand-gradient-bg shadow-aurora-glow">
            <Gift className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-base font-bold text-[#F8FAFC]">
                Give 3, Get 3 Free AI Resumes
              </h3>
              <Badge variant="verified" className="font-mono">
                {totalReferrals} referred
              </Badge>
            </div>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#94A3B8]">
              Share your personal link with classmates. When they sign in with Google and
              save their Master Profile, <strong className="text-[#F8FAFC]">both of you instantly earn +3 tailoring credits</strong>.
            </p>
          </div>
        </div>
      </div>

      {isConfigured && !user ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)] px-4 py-3 text-xs">
          <span className="text-[#94A3B8]">
            Sign in with Google to generate your unique referral link.
          </span>
          <Button variant="gradient" size="sm" onClick={() => void signInWithGoogle()}>
            Sign in with Google
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            readOnly
            value={referralUrl}
            aria-label="Your referral link"
            className="dark-input h-10 flex-1 rounded-lg px-3 font-mono text-xs text-[#CBD5E1]"
          />
          <Button variant="outline" size="default" onClick={() => void handleCopy()} className="h-10 shrink-0">
            {copied ? (
              <Check className="h-4 w-4 text-[#34D399]" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? 'Copied!' : 'Copy Link'}
          </Button>
          <Button
            asChild
            variant="verified"
            size="default"
            className="h-10 shrink-0"
          >
            <a
              href={`https://wa.me/?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Share2 className="h-4 w-4" />
              Share on WhatsApp
            </a>
          </Button>
        </div>
      )}
    </div>
  );
}
