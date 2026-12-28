'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  LifeBuoy,
  Loader2,
  Mail,
  Send,
  X,
} from 'lucide-react';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_EMAIL,
  type SupportCategory,
} from '@/lib/support-config';
import { useAuth } from '@/components/AuthProvider';

const FAQS = [
  {
    q: 'How do I connect Chrome Extension v1.2.3 & run 1-Click Apply?',
    a: 'Open /extension, download fresherats-extension.zip, unzip it, enable Developer Mode in chrome://extensions, and click Load unpacked. Then open the side panel, click "Connect & Sync Profile" once, visit any supported ATS job, and hit "Start 1-Click Apply Flow".',
  },
  {
    q: 'How does FresherATS handle Workday "Create Account" / multi-step pages?',
    a: 'When you view a Workday job description before clicking Apply, the extension automatically caches that JD per hostname. After you sign in to the company portal and reach Autofill / My Information, it reuses the cached JD so Match %, PDF generation, and Autofill continue seamlessly.',
  },
  {
    q: 'I completed a Razorpay payment — how does plan activation work?',
    a: 'Plans activate immediately after payment verification (and via our backup Razorpay webhook if you close the tab early). If activation is delayed by more than 2 minutes, submit a "Payment / Plan" ticket here with your Razorpay Payment ID (starts with pay_...) or email help.fresherats@gmail.com.',
  },
  {
    q: 'How do the 14-day free trial, 3 auto-applies, and referral credits work?',
    a: 'Every account starts with a 14-Day Free Trial including 3 AI tailored resumes, 3 auto-applies, and 3 Q&A drafts. Lock in 50% OFF across Starter Pack (₹99), Pro Apply (₹299), or Placement Complete (₹599) anytime on /pricing. Referring a classmate who saves their Master Profile grants +3 extra tailoring credits to both of you.',
  },
];

export function SupportWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'faq' | 'ticket'>('faq');
  const [expandedFaq, setExpandedFaq] = useState<number>(0);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Form state
  const [category, setCategory] = useState<SupportCategory>('bug');
  const [email, setEmail] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          category,
          subject: subject.trim(),
          message: message.trim(),
          paymentId: category === 'payment' ? paymentId.trim() : undefined,
          pageUrl: typeof window !== 'undefined' ? window.location.href : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ticketCode) {
        setFormError(data?.error || 'Could not submit ticket. Please try again.');
        return;
      }
      setConfirmedCode(String(data.ticketCode));
    } catch {
      setFormError(`Network error. Please email ${SUPPORT_EMAIL} directly.`);
    } finally {
      setSubmitting(false);
    }
  };

  const resetTicketForm = () => {
    setConfirmedCode(null);
    setSubject('');
    setMessage('');
    setPaymentId('');
    setFormError(null);
  };

  return (
    <>
      {/* Outside Placement: Midnight Obsidian floating pill (desktop label, compact icon on mobile) */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open Help & Support"
        className="glass-surface fixed bottom-5 right-5 z-[55] flex items-center gap-2 rounded-full border border-[rgba(99,102,241,0.45)] px-3.5 py-2.5 text-xs font-semibold text-[#F8FAFC] shadow-[0_12px_32px_-6px_rgba(9,11,20,0.9),0_0_20px_-6px_rgba(34,211,238,0.45)] transition-all hover:scale-[1.03] hover:border-[rgba(34,211,238,0.65)] sm:px-4"
      >
        <LifeBuoy className="h-4 w-4 text-[#22D3EE]" />
        <span className="hidden sm:inline">Help &amp; Support</span>
      </button>

      {/* Opened Support Modal / Drawer */}
      {open ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-end bg-black/70 p-0 backdrop-blur-sm sm:p-5"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Help & Support"
            onClick={(e) => e.stopPropagation()}
            className="glass-surface flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[rgba(99,102,241,0.4)] shadow-2xl sm:max-w-[440px] sm:rounded-2xl"
          >
            {/* Header + Direct Email Bar */}
            <div className="border-b border-[rgba(255,255,255,0.09)] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="brand-gradient-bg flex h-8 w-8 items-center justify-center rounded-lg text-white">
                    <LifeBuoy className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-heading text-sm font-bold text-[#F8FAFC]">
                      Help &amp; Support
                    </h2>
                    <p className="text-[11px] text-[#94A3B8]">
                      Quick answers &amp; direct founder support
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Help & Support"
                  className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[rgba(34,211,238,0.28)] bg-[rgba(9,11,20,0.75)] px-3 py-2">
                <span className="truncate font-mono text-[11px] text-[#22D3EE]">
                  {SUPPORT_EMAIL}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyEmail()}
                    className="inline-flex items-center gap-1 rounded-md border border-[rgba(255,255,255,0.12)] px-2 py-1 text-[10px] font-medium text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white"
                  >
                    {copiedEmail ? (
                      <Check className="h-3 w-3 text-[#34D399]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedEmail ? 'Copied' : 'Copy Email'}
                  </button>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
                      'FresherATS Support Request'
                    )}`}
                    className="inline-flex items-center gap-1 rounded-md border border-[rgba(34,211,238,0.35)] bg-[#06B6D4]/15 px-2 py-1 text-[10px] font-medium text-[#67E8F9] hover:bg-[#06B6D4]/25"
                  >
                    <Mail className="h-3 w-3" />
                    Email Directly
                  </a>
                </div>
              </div>

              {/* Tabs */}
              <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-lg bg-[rgba(9,11,20,0.7)] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('faq')}
                  className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === 'faq'
                      ? 'bg-[rgba(99,102,241,0.28)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.45)]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Quick Help (FAQs)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ticket')}
                  className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === 'ticket'
                      ? 'bg-[rgba(99,102,241,0.28)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.45)]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Create Ticket / Feedback
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4">
              {activeTab === 'faq' ? (
                <div className="space-y-2.5">
                  {FAQS.map((item, idx) => {
                    const isOpen = expandedFaq === idx;
                    return (
                      <div
                        key={item.q}
                        className="overflow-hidden rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.65)]"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedFaq(isOpen ? -1 : idx)}
                          className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left text-xs font-semibold text-[#F8FAFC] hover:bg-white/[0.03]"
                        >
                          <span>{item.q}</span>
                          {isOpen ? (
                            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                          )}
                        </button>
                        {isOpen ? (
                          <p className="border-t border-[rgba(255,255,255,0.06)] px-3.5 py-3 text-[11.5px] leading-relaxed text-[#CBD5E1]">
                            {item.a}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ticket')}
                      className="text-xs font-medium text-[#22D3EE] hover:underline"
                    >
                      Still stuck? Submit a Support Ticket →
                    </button>
                  </div>
                </div>
              ) : confirmedCode ? (
                <div className="space-y-4 rounded-xl border border-[#34D399]/35 bg-[#10B981]/10 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-[#34D399]" />
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#34D399]">
                      Ticket Logged Successfully
                    </p>
                    <p className="mt-1 font-mono text-2xl font-bold text-[#F8FAFC]">
                      {confirmedCode}
                    </p>
                  </div>
                  <p className="text-xs leading-relaxed text-[#CBD5E1]">
                    Your request is saved directly in the founder inbox for review. For
                    urgent issues, email{' '}
                    <a
                      href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
                        `[${confirmedCode}] Urgent: ${subject}`
                      )}`}
                      className="font-mono text-[#22D3EE] underline"
                    >
                      {SUPPORT_EMAIL}
                    </a>{' '}
                    with your Ticket ID.
                  </p>
                  <button
                    type="button"
                    onClick={resetTicketForm}
                    className="w-full rounded-lg border border-[rgba(255,255,255,0.14)] bg-[rgba(9,11,20,0.75)] py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[rgba(34,211,238,0.45)]"
                  >
                    Submit Another
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[#CBD5E1]">
                      Category
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SUPPORT_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategory(cat.id)}
                          className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-all ${
                            category === cat.id
                              ? 'border-[#22D3EE]/60 bg-[#06B6D4]/15 text-[#F8FAFC]'
                              : 'border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)] text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="support-email"
                      className="mb-1 block text-[11px] font-medium text-[#CBD5E1]"
                    >
                      Your Email
                    </label>
                    <input
                      id="support-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@college.edu"
                      className="dark-input w-full rounded-lg px-3 py-2 text-xs"
                    />
                  </div>

                  {category === 'payment' ? (
                    <div>
                      <label
                        htmlFor="support-payment-id"
                        className="mb-1 block text-[11px] font-medium text-[#22D3EE]"
                      >
                        Razorpay Payment ID (optional)
                      </label>
                      <input
                        id="support-payment-id"
                        type="text"
                        value={paymentId}
                        onChange={(e) => setPaymentId(e.target.value)}
                        placeholder="pay_Q9x7K2..."
                        className="dark-input w-full rounded-lg px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="support-subject"
                      className="mb-1 block text-[11px] font-medium text-[#CBD5E1]"
                    >
                      Subject
                    </label>
                    <input
                      id="support-subject"
                      type="text"
                      required
                      maxLength={180}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Short summary of your issue or idea"
                      className="dark-input w-full rounded-lg px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="support-message"
                      className="mb-1 block text-[11px] font-medium text-[#CBD5E1]"
                    >
                      Message
                    </label>
                    <textarea
                      id="support-message"
                      required
                      rows={4}
                      maxLength={2000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share details so we can help quickly..."
                      className="dark-input w-full rounded-lg p-3 text-xs leading-relaxed"
                    />
                    <p className="mt-1 text-right font-mono text-[10px] text-[#64748B]">
                      {message.length}/2000
                    </p>
                  </div>

                  {formError ? (
                    <p className="pill-trap rounded-lg px-3 py-2 text-[11px]">
                      {formError}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="brand-gradient-bg flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white shadow-aurora-glow hover:brightness-110 disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {submitting ? 'Submitting...' : 'Submit Ticket'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
