'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  SUPPORT_CATEGORIES,
  isAdminEmail,
  type SupportCategory,
  type SupportTicket,
  type SupportTicketStatus,
} from '@/lib/support-config';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/AuthProvider';
import { formatRelativeTime } from '@/lib/utils';

type FilterTab = 'all' | 'open' | 'resolved';

function categoryBadgeVariant(cat: SupportCategory) {
  if (cat === 'payment') return 'cyan' as const;
  if (cat === 'bug') return 'trap' as const;
  if (cat === 'broken_job') return 'greenhouse' as const;
  return 'verified' as const;
}

export function AdminTicketsClient() {
  const { user, loading: authLoading, isConfigured, signInWithGoogle } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [counts, setCounts] = useState({ open: 0, resolved: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [restricted, setRestricted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRestricted(false);
    try {
      const res = await fetch('/api/support', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        setRestricted(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not load support tickets.');
        return;
      }
      setTickets((data.tickets ?? []) as SupportTicket[]);
      setCounts(data.counts ?? { open: 0, resolved: 0, total: 0 });
    } catch {
      setError('Network error reaching /api/support.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (isConfigured && (!user || !isAdminEmail(user.email))) {
      setRestricted(true);
      setLoading(false);
      return;
    }
    void fetchTickets();
  }, [authLoading, isConfigured, user, fetchTickets]);

  const toggleStatus = async (ticket: SupportTicket) => {
    const nextStatus: SupportTicketStatus =
      ticket.status === 'open' ? 'resolved' : 'open';
    setUpdatingId(ticket.id);
    try {
      const res = await fetch('/api/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ticket.id, status: nextStatus }),
      });
      if (res.ok) {
        setTickets((prev) => {
          const updated = prev.map((t) =>
            t.id === ticket.id ? { ...t, status: nextStatus } : t
          );
          setCounts({
            open: updated.filter((t) => t.status === 'open').length,
            resolved: updated.filter((t) => t.status === 'resolved').length,
            total: updated.length,
          });
          return updated;
        });
      }
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#22D3EE]" />
      </div>
    );
  }

  if (restricted) {
    return (
      <div className="relative z-10 mx-auto max-w-xl px-4 pb-20 pt-20">
        <div className="glass-surface space-y-4 rounded-2xl border border-[#F43F5E]/35 p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#FB7185]" />
          <p className="font-mono text-xs uppercase tracking-widest text-[#FB7185]">
            403 Access Restricted
          </p>
          <h1 className="font-heading text-2xl font-bold text-[#F8FAFC]">
            Founder Inbox Only
          </h1>
          <p className="text-xs leading-relaxed text-[#94A3B8]">
            This support ticket dashboard is strictly restricted to authorized
            FresherATS founder emails.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            {!user && isConfigured ? (
              <Button variant="gradient" size="sm" onClick={() => void signInWithGoogle()}>
                Sign in with Admin Google Account
              </Button>
            ) : null}
            <Button asChild variant="outline" size="sm">
              <Link href="/">← Back to Job Board</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const visibleTickets =
    filter === 'all' ? tickets : tickets.filter((t) => t.status === filter);

  return (
    <div className="relative z-10 mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="cyan" className="mb-2">
            Private Founder Inbox
          </Badge>
          <h1 className="font-heading text-2xl font-bold text-[#F8FAFC]">
            Support Tickets &amp; Feedback
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Logged directly from the global Help &amp; Support widget across FresherATS.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void fetchTickets()}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#22D3EE]" />
          Refresh Inbox
        </Button>
      </div>

      {/* 3 KPI Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Open Tickets</span>
            <Clock className="h-4 w-4 text-[#FBBF24]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#FBBF24]">
            {counts.open}
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Resolved</span>
            <CheckCircle2 className="h-4 w-4 text-[#34D399]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#34D399]">
            {counts.resolved}
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#94A3B8]">Total</span>
            <Inbox className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-[#F8FAFC]">
            {counts.total}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="mb-5 flex items-center gap-2">
        {(['all', 'open', 'resolved'] as FilterTab[]).map((tab) => {
          const active = filter === tab;
          const count =
            tab === 'all' ? counts.total : tab === 'open' ? counts.open : counts.resolved;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize transition-colors ${
                active
                  ? 'bg-[rgba(99,102,241,0.22)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.45)]'
                  : 'bg-[rgba(255,255,255,0.03)] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab} ({count})
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="pill-trap mb-5 rounded-xl px-4 py-3 text-xs">{error}</div>
      ) : null}

      {/* Ticket Cards */}
      {visibleTickets.length === 0 ? (
        <div className="glass-surface rounded-2xl p-12 text-center text-xs text-[#94A3B8]">
          No {filter === 'all' ? '' : filter} support tickets yet.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleTickets.map((ticket) => {
            const catMeta = SUPPORT_CATEGORIES.find((c) => c.id === ticket.category);
            const mailtoSubject = `[${ticket.ticket_code}] Re: ${ticket.subject}`;
            const mailtoHref = `mailto:${encodeURIComponent(ticket.email)}?subject=${encodeURIComponent(
              mailtoSubject
            )}`;
            return (
              <article
                key={ticket.id}
                className="glass-card space-y-3 rounded-2xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-[rgba(255,255,255,0.14)] bg-[rgba(9,11,20,0.8)] px-2.5 py-1 font-mono text-xs font-bold text-[#22D3EE]">
                      {ticket.ticket_code}
                    </span>
                    <Badge variant={categoryBadgeVariant(ticket.category)}>
                      {catMeta?.label ?? ticket.category}
                    </Badge>
                    <Badge variant={ticket.status === 'resolved' ? 'verified' : 'trap'}>
                      {ticket.status === 'resolved' ? 'Resolved' : 'Open'}
                    </Badge>
                    <span className="rounded-full border border-[rgba(255,255,255,0.1)] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] uppercase text-[#CBD5E1]">
                      Plan: {ticket.user_plan}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    {formatRelativeTime(ticket.created_at)} •{' '}
                    {new Date(ticket.created_at).toLocaleString()}
                  </span>
                </div>

                <div>
                  <h2 className="font-heading text-base font-bold text-[#F8FAFC]">
                    {ticket.subject}
                  </h2>
                  <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#CBD5E1]">
                    {ticket.message}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[rgba(255,255,255,0.07)] pt-3 text-[11px] text-[#94A3B8]">
                  <span>
                    <strong className="text-[#CBD5E1]">Student:</strong>{' '}
                    <span className="font-mono text-[#F8FAFC]">{ticket.email}</span>
                  </span>
                  {ticket.payment_id ? (
                    <span>
                      <strong className="text-[#CBD5E1]">Payment ID:</strong>{' '}
                      <span className="font-mono text-[#22D3EE]">
                        {ticket.payment_id}
                      </span>
                    </span>
                  ) : null}
                  {ticket.page_url ? (
                    <a
                      href={ticket.page_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#A78BFA] hover:underline"
                    >
                      <span className="max-w-[260px] truncate">{ticket.page_url}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Button asChild variant="gradient" size="sm">
                    <a href={mailtoHref}>
                      <Mail className="h-3.5 w-3.5" />
                      Reply via Email
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={updatingId === ticket.id}
                    onClick={() => void toggleStatus(ticket)}
                  >
                    {updatingId === ticket.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : ticket.status === 'open' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-[#FBBF24]" />
                    )}
                    {ticket.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
