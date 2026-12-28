'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageSquarePlus,
  Star,
  X,
  CheckCircle2,
} from 'lucide-react';
import type { StudentReview } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/components/AuthProvider';

const INITIAL_VISIBLE = 10;

interface StudentReviewsSectionProps {
  id?: string;
  initialReviews?: StudentReview[];
  initialCount?: number;
  initialAverageRating?: number;
}

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function StudentReviewsSection({
  id = 'student-reviews',
  initialReviews,
  initialCount,
  initialAverageRating,
}: StudentReviewsSectionProps) {
  const hasInitial = Array.isArray(initialReviews) && initialReviews.length > 0;
  const { user, signInWithGoogle, isConfigured } = useAuth();
  const [reviews, setReviews] = useState<StudentReview[]>(initialReviews ?? []);
  const [avgRating, setAvgRating] = useState<number>(initialAverageRating ?? 4.9);
  const [totalCount, setTotalCount] = useState<number>(
    initialCount ?? initialReviews?.length ?? 0
  );
  const [loading, setLoading] = useState<boolean>(!hasInitial);
  const [expanded, setExpanded] = useState<boolean>(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [displayName, setDisplayName] = useState<string>('');
  const [roleTag, setRoleTag] = useState<string>('');
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/reviews', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = (data.reviews ?? []) as StudentReview[];
        setReviews(list);
        setTotalCount(typeof data.count === 'number' ? data.count : list.length);
        setAvgRating(typeof data.averageRating === 'number' ? data.averageRating : 0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user?.fullName && !displayName) {
      setDisplayName(user.fullName);
    }
  }, [user?.fullName, displayName]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const visibleReviews = expanded ? reviews : reviews.slice(0, INITIAL_VISIBLE);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (isConfigured && !user) {
      await signInWithGoogle();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: displayName.trim(),
          roleTag: roleTag.trim(),
          rating,
          comment: comment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.review) {
        setError(data?.error || 'Could not submit your review.');
        return;
      }
      const nextList = [data.review as StudentReview, ...reviews];
      setReviews(nextList);
      setTotalCount(nextList.length);
      const nextAvg =
        Math.round(
          (nextList.reduce((s, r) => s + Number(r.rating || 0), 0) / nextList.length) * 10
        ) / 10;
      setAvgRating(nextAvg);
      setComment('');
      setRoleTag('');
      setRating(5);
      setSuccessMsg('Thanks! Your review is now live.');
      window.setTimeout(() => {
        setModalOpen(false);
        setSuccessMsg(null);
      }, 900);
    } catch {
      setError('Network error while submitting review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id={id}
      data-testid="student-reviews-section"
      className="relative z-10 mt-14 space-y-6"
    >
      {/* Header */}
      <div className="glass-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4 sm:px-6">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <Badge variant="verified" className="font-mono text-[11px]">
              <Star className="h-3 w-3 fill-[#FBBF24] text-[#FBBF24]" />
              {loading ? '—' : `${avgRating.toFixed(1)} ★ • ${totalCount} Student Reviews`}
            </Badge>
          </div>
          <h2 className="font-heading text-xl font-bold text-[#F8FAFC] sm:text-2xl">
            Trusted by Indian Freshers Applying Direct
          </h2>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Honest feedback from B.Tech, MCA, BCA, and analyst candidates using FresherATS
            across off-campus placement drives.
          </p>
        </div>

        <Button
          variant="gradient"
          size="sm"
          onClick={() => {
            setError(null);
            setSuccessMsg(null);
            setModalOpen(true);
          }}
        >
          <MessageSquarePlus className="h-4 w-4" />
          Write a Review
        </Button>
      </div>

      {/* Reviews Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-xs text-[#94A3B8]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#22D3EE]" />
          Loading student reviews...
        </div>
      ) : reviews.length === 0 ? (
        <div className="glass-card rounded-xl p-8 text-center text-xs text-[#94A3B8]">
          No reviews yet — be the first to share your experience!
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visibleReviews.map((review) => (
              <article
                key={review.id}
                data-review-card
                className="glass-card flex flex-col justify-between gap-3 rounded-xl p-4 sm:p-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[rgba(99,102,241,0.4)] bg-[rgba(79,70,229,0.2)] font-heading text-xs font-bold text-[#E2E8F0]">
                        {initialsOf(review.display_name)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-heading text-sm font-semibold text-[#F8FAFC]">
                          {review.display_name}
                        </h3>
                        <p className="truncate text-[11px] text-[#94A3B8]">
                          {review.role_tag}
                        </p>
                      </div>
                    </div>
                    <div
                      className="flex shrink-0 items-center gap-0.5"
                      aria-label={`${review.rating} out of 5 stars`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-3.5 w-3.5 ${
                            idx < review.rating
                              ? 'fill-[#FBBF24] text-[#FBBF24]'
                              : 'text-[#334155]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#CBD5E1]">
                    {review.comment}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1 text-[10.5px] text-[#64748B]">
                  <span className="font-mono text-[#34D399]/80">Verified Student</span>
                  <span className="font-mono">{review.created_label}</span>
                </div>
              </article>
            ))}
          </div>

          {totalCount > INITIAL_VISIBLE ? (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                size="default"
                data-testid="toggle-reviews-btn"
                onClick={() => setExpanded((v) => !v)}
                className="min-w-[210px]"
              >
                {expanded ? (
                  <>
                    <ChevronUp className="h-4 w-4 text-[#22D3EE]" />
                    Show Less
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4 text-[#22D3EE]" />
                    Show All Reviews ({totalCount})
                  </>
                )}
              </Button>
            </div>
          ) : null}
        </>
      )}

      {/* Write a Review Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Write a Review"
          data-testid="write-review-modal"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="glass-surface w-full max-w-md overflow-hidden rounded-2xl border border-[rgba(99,102,241,0.45)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.09)] px-5 py-4">
              <div>
                <h3 className="font-heading text-base font-bold text-[#F8FAFC]">
                  Write a Review
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Share your honest experience with other freshers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close review modal"
                className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isConfigured && !user ? (
              <div className="space-y-4 p-6 text-center">
                <p className="text-xs leading-relaxed text-[#CBD5E1]">
                  Sign in with Google so reviews stay authentic and tied to real student accounts.
                </p>
                <Button
                  variant="gradient"
                  className="w-full"
                  onClick={() => void signInWithGoogle()}
                >
                  Sign in with Google to Review
                </Button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 p-5">
                <div>
                  <Label className="mb-1.5 block">Rating</Label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        aria-label={`Rate ${starVal} stars`}
                        onClick={() => setRating(starVal)}
                        className="rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)] p-2 transition-colors hover:border-[#FBBF24]/50"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            starVal <= rating
                              ? 'fill-[#FBBF24] text-[#FBBF24]'
                              : 'text-[#475569]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="review-name">Your Name</Label>
                  <Input
                    id="review-name"
                    required
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Rohan Sharma"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="review-role">Batch / Role Tag</Label>
                  <Input
                    id="review-role"
                    required
                    maxLength={50}
                    value={roleTag}
                    onChange={(e) => setRoleTag(e.target.value)}
                    placeholder="e.g. B.Tech CSE '26"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="review-comment">Your Review</Label>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      {comment.length}/600
                    </span>
                  </div>
                  <Textarea
                    id="review-comment"
                    required
                    rows={4}
                    minLength={10}
                    maxLength={600}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="What helped you most (trap filter, ATS score lift, extension autofill, prep kit)?"
                  />
                </div>

                {error ? (
                  <p className="pill-trap rounded-lg px-3 py-2 text-[11px]">{error}</p>
                ) : null}
                {successMsg ? (
                  <p className="pill-verified flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {successMsg}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  variant="gradient"
                  disabled={submitting}
                  className="w-full"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  {submitting ? 'Publishing...' : 'Publish Review'}
                </Button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
