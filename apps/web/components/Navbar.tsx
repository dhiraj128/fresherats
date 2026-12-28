'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Puzzle, Sparkles, LogOut, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/AuthProvider';
import { isAdminEmail } from '@/lib/support-config';

const NAV_LINKS = [
  { href: '/', label: 'Jobs' },
  { href: '/tailor/custom', label: 'Resume Studio' },
  { href: '/applications', label: 'Applications' },
  { href: '/prep', label: 'Interview Prep' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/extension', label: 'Extension' },
];

export function Navbar() {
  const pathname = usePathname();
  const {
    user,
    creditsRemaining,
    plan,
    isPaid,
    trial,
    signInWithGoogle,
    signOut,
    isConfigured,
  } = useAuth();

  const planPillText = isPaid
    ? plan === 'placement_complete'
      ? 'COMPLETE ∞'
      : plan === 'pro_apply'
        ? 'PRO APPLY ∞'
        : plan === 'starter'
          ? 'STARTER'
          : plan === 'placement_season'
            ? 'SEASON ∞'
            : plan === 'pro'
              ? 'PRO ∞'
              : 'APPLY PASS ∞'
    : trial?.isEnded
      ? 'Trial ended'
      : `${trial ? trial.daysLeft : 14}d trial • ${creditsRemaining} left`;

  return (
    <header className="glass-surface sticky top-0 z-50 h-16 border-x-0 border-t-0">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Logo + FresherATS */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="brand-gradient-bg flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-[#F8FAFC] shadow-aurora-glow">
            FA
          </span>
          <span className="font-heading text-lg font-bold tracking-tight text-[#F8FAFC]">
            FresherATS
          </span>
        </Link>

        {/* Center Navigation */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href.replace('/custom', ''));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-[rgba(99,102,241,0.16)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.35)]'
                    : 'text-[#94A3B8] hover:bg-[rgba(255,255,255,0.05)] hover:text-[#F8FAFC]'
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Install Extension + Sign in with Google / Credit pill + avatar */}
        <div className="flex items-center gap-2.5">
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
            <Link href="/extension">
              <Puzzle className="h-3.5 w-3.5 text-[#22D3EE]" />
              Install Extension
            </Link>
          </Button>

          {user && (isConfigured || user.mode === 'local') ? (
            <div className="flex items-center gap-2">
              {isAdminEmail(user.email) ? (
                <Link
                  href="/admin/tickets"
                  className="hidden items-center gap-1 rounded-lg border border-[rgba(34,211,238,0.3)] bg-[#06B6D4]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#67E8F9] hover:bg-[#06B6D4]/20 lg:inline-flex"
                  title="Founder Support Inbox"
                >
                  <Inbox className="h-3 w-3" />
                  Admin Inbox
                </Link>
              ) : null}
              <Link
                href="/pricing"
                className="flex items-center gap-1.5 rounded-full border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.75)] px-3 py-1.5 font-mono text-[11px] text-[#F8FAFC] hover:border-[rgba(99,102,241,0.45)]"
                title="14-Day Free Trial usage or active plan"
              >
                <Sparkles className="h-3 w-3 text-[#22D3EE]" />
                {planPillText}
              </Link>
              <Link
                href="/profile"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[rgba(99,102,241,0.45)] brand-gradient-bg text-xs font-semibold text-[#F8FAFC] hover:brightness-110"
                title={`${user.fullName} — Edit Master Profile`}
              >
                {user.fullName
                  .split(/\s+/)
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </Link>
              {isConfigured ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={signOut}
                  aria-label="Sign out"
                  className="h-8 w-8"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          ) : (
            <Button variant="gradient" size="sm" onClick={() => void signInWithGoogle()}>
              Sign in with Google
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
