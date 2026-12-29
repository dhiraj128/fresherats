'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Puzzle, LogOut, Inbox, User as UserIcon, ChevronDown, Sparkles } from 'lucide-react';
import { getPlanDisplayName } from '@fresher-ats/shared';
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
];

const CHROME_STORE_URL = (process.env.NEXT_PUBLIC_CHROME_STORE_URL ?? '').trim();
const HAS_CHROME_STORE_URL = /^https?:\/\//i.test(CHROME_STORE_URL);

export function Navbar() {
  const pathname = usePathname();
  const {
    user,
    plan,
    isPaid,
    trial,
    openAuthModal,
    signOut,
    isConfigured,
  } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  // Close menu when route changes
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const isAdmin = Boolean(user && isAdminEmail(user.email));
  const planStatusLabel = isPaid
    ? `${getPlanDisplayName(plan)} • Active`
    : trial?.isEnded
      ? 'Free Trial ended'
      : `Free Trial • ${trial ? trial.daysLeft : 14} days left`;

  const initials = user
    ? user.fullName
        .split(/\s+/)
        .map((p) => p[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'U'
    : 'U';

  return (
    <header className="glass-surface sticky top-0 z-50 h-16 border-x-0 border-t-0">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Brand Icon + FresherATS */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
          <img
            src="/icon-96.png"
            alt="FresherATS"
            width={32}
            height={32}
            className="h-8 w-8 shrink-0 rounded-lg shadow-sm"
          />
          <span className="whitespace-nowrap font-heading text-lg font-bold tracking-tight text-[#F8FAFC]">
            FresherATS
          </span>
        </Link>

        {/* Center Navigation (strict single-line links, no duplicate Extension text link) */}
        <nav className="hidden shrink-0 items-center gap-1 md:flex" aria-label="Primary">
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
                  'shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors',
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

        {/* Right: Single Install Extension button + Sign in / Avatar Dropdown */}
        <div className="flex shrink-0 items-center gap-2.5">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="hidden shrink-0 whitespace-nowrap sm:inline-flex"
          >
            {HAS_CHROME_STORE_URL ? (
              <a
                href={CHROME_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="nav-install-extension"
              >
                <Puzzle className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                Install Extension
              </a>
            ) : (
              <Link href="/extension" data-testid="nav-install-extension">
                <Puzzle className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                Install Extension
              </Link>
            )}
          </Button>

          {user && (isConfigured || user.mode === 'local') ? (
            <div ref={menuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Open account menu"
                data-testid="nav-avatar-btn"
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[rgba(99,102,241,0.45)] bg-[rgba(9,11,20,0.65)] p-0.5 pr-2 transition-colors hover:border-[#22D3EE]/60"
              >
                <span className="brand-gradient-bg flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-[#F8FAFC]">
                  {initials}
                </span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 text-[#94A3B8] transition-transform',
                    menuOpen ? 'rotate-180 text-[#F8FAFC]' : ''
                  )}
                />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  data-testid="nav-avatar-menu"
                  className="glass-surface absolute right-0 top-[calc(100%+10px)] z-[60] w-64 overflow-hidden rounded-xl border border-[rgba(99,102,241,0.35)] shadow-[0_20px_50px_-10px_rgba(0,0,0,0.85)]"
                >
                  <div className="border-b border-[rgba(255,255,255,0.08)] px-4 py-3">
                    <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                      {user.fullName}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#94A3B8]">
                      {user.email}
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[rgba(34,211,238,0.3)] bg-[#06B6D4]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#67E8F9]">
                      <Sparkles className="h-3 w-3 shrink-0" />
                      {planStatusLabel}
                    </div>
                  </div>

                  <div className="p-1.5 text-xs">
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-[#F8FAFC]"
                    >
                      <UserIcon className="h-3.5 w-3.5 shrink-0 text-[#A78BFA]" />
                      Master Profile
                    </Link>

                    {isAdmin ? (
                      <Link
                        href="/admin/tickets"
                        role="menuitem"
                        data-testid="menu-admin-inbox"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-[#67E8F9] transition-colors hover:bg-[#06B6D4]/15"
                      >
                        <Inbox className="h-3.5 w-3.5 shrink-0" />
                        Admin Inbox
                      </Link>
                    ) : null}

                    {isConfigured ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          void signOut();
                        }}
                        className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-[#FCA5A5] transition-colors hover:bg-[#F43F5E]/15"
                      >
                        <LogOut className="h-3.5 w-3.5 shrink-0" />
                        Sign Out
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <Button
              variant="gradient"
              size="sm"
              data-testid="nav-sign-in-btn"
              className="shrink-0 whitespace-nowrap"
              onClick={() => openAuthModal()}
            >
              Sign In
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
