'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  FileText,
  ShieldAlert,
  SlidersHorizontal,
  X,
  Puzzle,
  Loader2,
} from 'lucide-react';
import type { JobListItem, StudentReview } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { FilterSidebar, type JobFilters } from '@/components/FilterSidebar';
import { JobCard, JobCardSkeleton } from '@/components/JobCard';
import { JobPreviewModal } from '@/components/JobPreviewModal';
import { StudentReviewsSection } from '@/components/StudentReviewsSection';

interface JobBoardClientProps {
  initialJobs: JobListItem[];
  initialTotalActive: number;
  initialTrapCount: number;
  initialHasMore: boolean;
  dataSource: 'supabase' | 'local';
  initialReviews?: StudentReview[];
  initialReviewCount?: number;
  initialAvgRating?: number;
}

const DEFAULT_FILTERS: JobFilters = {
  category: 'All',
  experience: 'all',
  location: 'All',
  ats: 'all',
  freshness: 'all',
  hideTraps: true,
};

const PAGE_SIZE = 24;

export function JobBoardClient({
  initialJobs,
  initialTotalActive,
  initialTrapCount,
  initialHasMore,
  dataSource,
  initialReviews,
  initialReviewCount,
  initialAvgRating,
}: JobBoardClientProps) {
  const [query, setQuery] = useState('');
  const [heroLocation, setHeroLocation] = useState('All');
  const [filters, setFilters] = useState<JobFilters>(DEFAULT_FILTERS);
  const [jobs, setJobs] = useState<JobListItem[]>(initialJobs);
  const [total, setTotal] = useState<number>(initialTotalActive);
  const [trapCount, setTrapCount] = useState<number>(initialTrapCount);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [previewJob, setPreviewJob] = useState<JobListItem | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const firstFetchSkipped = useRef(false);

  // Hydrate initial filters from URL query params (shareable links) + capture OAuth error banner
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const err = sp.get('authError');
    if (err) {
      setAuthError(err);
    }
    const urlQ = sp.get('q') ?? '';
    const urlCat = sp.get('category') ?? 'All';
    const urlExp = sp.get('experience') ?? 'all';
    const urlLoc = sp.get('location') ?? 'All';
    const urlAts = sp.get('ats') ?? 'all';
    const urlFresh = (sp.get('freshness') ?? 'all') as JobFilters['freshness'];
    const urlHideTraps = sp.get('hideTraps');

    const hasUrlFilters =
      Boolean(urlQ) ||
      urlCat !== 'All' ||
      urlExp !== 'all' ||
      urlLoc !== 'All' ||
      urlAts !== 'all' ||
      urlFresh !== 'all' ||
      urlHideTraps === 'false';

    if (hasUrlFilters) {
      setQuery(urlQ);
      setHeroLocation(urlLoc);
      setFilters({
        category: urlCat,
        experience: urlExp,
        location: urlLoc,
        ats: urlAts,
        freshness: ['all', '24h', '3d', '7d'].includes(urlFresh) ? urlFresh : 'all',
        hideTraps: urlHideTraps === 'false' ? false : true,
      });
    } else {
      firstFetchSkipped.current = true;
    }
    setHydrated(true);
  }, []);

  const syncUrlParams = useCallback((searchText: string, nextFilters: JobFilters) => {
    const sp = new URLSearchParams();
    if (searchText.trim()) sp.set('q', searchText.trim());
    if (nextFilters.category !== 'All') sp.set('category', nextFilters.category);
    if (nextFilters.experience !== 'all') sp.set('experience', nextFilters.experience);
    if (nextFilters.location !== 'All') sp.set('location', nextFilters.location);
    if (nextFilters.ats !== 'all') sp.set('ats', nextFilters.ats);
    if (nextFilters.freshness !== 'all') sp.set('freshness', nextFilters.freshness);
    if (!nextFilters.hideTraps) sp.set('hideTraps', 'false');

    const qs = sp.toString();
    const target = qs ? `/?${qs}` : '/';
    window.history.replaceState(null, '', target);
  }, []);

  const fetchJobs = useCallback(
    async (
      searchText: string,
      nextFilters: JobFilters,
      targetPage: number,
      append: boolean
    ) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set('q', searchText.trim());
        if (nextFilters.category !== 'All') params.set('category', nextFilters.category);
        if (nextFilters.experience !== 'all') params.set('experience', nextFilters.experience);
        if (nextFilters.location !== 'All') params.set('location', nextFilters.location);
        if (nextFilters.ats !== 'all') params.set('ats', nextFilters.ats);
        if (nextFilters.freshness !== 'all') params.set('freshness', nextFilters.freshness);
        params.set('hideTraps', String(nextFilters.hideTraps));
        params.set('page', String(targetPage));
        params.set('limit', String(PAGE_SIZE));

        const res = await fetch(`/api/jobs?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          jobs: JobListItem[];
          total: number;
          trapCount: number;
          hasMore: boolean;
        };

        setJobs((prev) => (append ? [...prev, ...data.jobs] : data.jobs));
        setTotal(data.total);
        setTrapCount(data.trapCount);
        setHasMore(data.hasMore);
        setPage(targetPage);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  // Debounced search & filter effect synced with URL
  useEffect(() => {
    if (!hydrated) return;
    if (firstFetchSkipped.current) {
      firstFetchSkipped.current = false;
      return;
    }
    syncUrlParams(query, filters);
    const timer = setTimeout(() => {
      void fetchJobs(query, filters, 1, false);
    }, 220);
    return () => clearTimeout(timer);
  }, [filters, query, hydrated, fetchJobs, syncUrlParams]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const nextFilters = { ...filters, location: heroLocation };
    setFilters(nextFilters);
    syncUrlParams(query, nextFilters);
    void fetchJobs(query, nextFilters, 1, false);
  };

  const handleReset = () => {
    setQuery('');
    setHeroLocation('All');
    setFilters(DEFAULT_FILTERS);
    window.history.replaceState(null, '', '/');
    void fetchJobs('', DEFAULT_FILTERS, 1, false);
  };

  const activeFilterCount =
    (filters.category !== 'All' ? 1 : 0) +
    (filters.experience !== 'all' ? 1 : 0) +
    (filters.location !== 'All' ? 1 : 0) +
    (filters.ats !== 'all' ? 1 : 0) +
    (filters.freshness !== 'all' ? 1 : 0) +
    (!filters.hideTraps ? 1 : 0);

  return (
    <div className="relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 sm:pt-8">
      {authError ? (
        <div className="pill-trap mb-5 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs">
          <span>
            <strong>Google Sign-In Error:</strong> {authError}
          </span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="rounded border border-current/25 px-2 py-0.5 text-[10px] hover:bg-white/10"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Compact Centered Hero */}
      <section className="mx-auto mb-8 max-w-3xl text-center sm:mb-10">
        <div className="pill-verified mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-medium">
          <span className="h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
          <span className="font-mono">{total}</span>
          <span>Live Direct-ATS Fresher Roles</span>
          {dataSource === 'local' ? (
            <span className="ml-1 rounded bg-[rgba(9,11,20,0.45)] px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8]">
              DEMO SEED
            </span>
          ) : null}
        </div>

        <h1 className="font-heading text-3xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-5xl sm:leading-[1.12]">
          Skip Aggregators. Apply Direct with a{' '}
          <span className="brand-gradient-text">1-Click ATS Resume</span>
        </h1>

        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
          Verified India &amp; Remote fresher roles across Greenhouse, Lever, Ashby,
          SmartRecruiters, Workable, Recruitee &amp; Workday — with 2+ yr trap detection.
        </p>

        {/* Inline Search Bar */}
        <form
          onSubmit={handleHeroSearch}
          className="glass-surface mx-auto mt-6 flex max-w-2xl flex-col gap-2 rounded-xl p-2 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search role, company, or skill..."
              className="dark-input h-10 w-full rounded-lg border-transparent bg-transparent pl-9 pr-3 text-sm focus:border-transparent focus:shadow-none"
            />
          </div>
          <select
            aria-label="Location filter"
            value={heroLocation}
            onChange={(e) => {
              const loc = e.target.value;
              setHeroLocation(loc);
              setFilters((prev) => ({ ...prev, location: loc }));
            }}
            className="dark-input h-10 rounded-lg px-3 text-xs sm:w-40"
          >
            <option value="All" className="bg-[#090B14]">India &amp; Remote</option>
            <option value="Bengaluru" className="bg-[#090B14]">Bengaluru</option>
            <option value="Hyderabad" className="bg-[#090B14]">Hyderabad</option>
            <option value="Pune" className="bg-[#090B14]">Pune</option>
            <option value="Mumbai" className="bg-[#090B14]">Mumbai</option>
            <option value="Chennai" className="bg-[#090B14]">Chennai</option>
            <option value="Gurugram" className="bg-[#090B14]">Gurugram</option>
            <option value="Noida" className="bg-[#090B14]">Noida</option>
            <option value="Remote" className="bg-[#090B14]">Remote Only</option>
          </select>
          <Button type="submit" variant="gradient" size="default" className="h-10 px-5">
            Search
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-[#64748B]">
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            <FileText className="h-3.5 w-3.5 text-[#A78BFA]" />
            Import Master PDF Resume
          </Link>
          <span>•</span>
          <Link href="/tailor/custom" className="text-[#94A3B8] hover:text-[#F8FAFC]">
            Paste Custom JD →
          </Link>
          <span className="hidden lg:inline">•</span>
          <Link
            href="/extension"
            className="hidden items-center gap-1.5 text-[#22D3EE] hover:brightness-110 lg:inline-flex"
          >
            <Puzzle className="h-3.5 w-3.5" />
            Chrome Extension Autofill
          </Link>
        </div>
      </section>

      {/* Mobile Filter Trigger Bar */}
      <div className="mb-4 flex items-center justify-between gap-2 lg:hidden">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setMobileFiltersOpen(true)}
          className="gap-2"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#A78BFA]" />
          Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
        </Button>
        <p className="text-[11px] text-[#94A3B8]">
          <span className="font-mono font-semibold text-[#F8FAFC]">{total}</span> roles
        </p>
      </div>

      {/* Main Board: Sticky Sidebar (desktop) + 2-Column Job Grid */}
      <div className="flex flex-col gap-6 lg:flex-row">
        <FilterSidebar
          filters={filters}
          onChange={setFilters}
          onReset={handleReset}
          hiddenTrapCount={trapCount}
        />

        <main className="min-w-0 flex-1">
          <div className="mb-4 hidden items-center justify-between lg:flex">
            <p className="text-xs text-[#94A3B8]">
              Showing{' '}
              <span className="font-mono font-semibold text-[#F8FAFC]">{jobs.length}</span> of{' '}
              <span className="font-mono font-semibold text-[#F8FAFC]">{total}</span>{' '}
              direct-ATS roles
              {filters.hideTraps && trapCount > 0 ? (
                <span className="ml-2 inline-flex items-center gap-1 text-[#34D399]">
                  • {trapCount} hidden 2+ yr traps excluded
                </span>
              ) : null}
            </p>
            {loading ? (
              <span className="font-mono text-[11px] text-[#22D3EE]">Updating...</span>
            ) : null}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <JobCardSkeleton key={idx} />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <div className="glass-surface flex flex-col items-center justify-center rounded-xl px-6 py-16 text-center">
              <ShieldAlert className="mb-3 h-8 w-8 text-[#64748B]" />
              <h3 className="font-heading text-base font-semibold text-[#F8FAFC]">
                No matching fresher roles found
              </h3>
              <p className="mt-1 max-w-sm text-xs text-[#94A3B8]">
                Try broadening your freshness window, location, or ATS filter. You can also
                paste any external JD into Resume Studio.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" onClick={handleReset}>
                  Reset Filters
                </Button>
                <Button asChild variant="gradient" size="sm">
                  <Link href="/tailor/custom">Open Resume Studio</Link>
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {jobs.map((job) => (
                  <JobCard key={job.id} job={job} onPreview={setPreviewJob} />
                ))}
              </div>

              {hasMore ? (
                <div className="mt-8 flex justify-center">
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={loadingMore}
                    onClick={() => void fetchJobs(query, filters, page + 1, true)}
                    className="min-w-[200px]"
                  >
                    {loadingMore ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-[#22D3EE]" />
                        Loading more...
                      </>
                    ) : (
                      `Load More Roles (${total - jobs.length} left)`
                    )}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </main>
      </div>

      {/* Student Reviews & Feedback (below full job grid, outside left Filter sidebar) */}
      <StudentReviewsSection
        id="home-student-reviews"
        initialReviews={initialReviews}
        initialCount={initialReviewCount}
        initialAverageRating={initialAvgRating}
      />

      {/* Mobile Bottom-Sheet Filter Drawer */}
      {mobileFiltersOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-end bg-black/75 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="glass-surface flex max-h-[85vh] w-full flex-col rounded-t-2xl border-t border-[rgba(99,102,241,0.4)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.09)] px-4 py-3">
              <span className="font-heading text-sm font-bold text-[#F8FAFC]">
                Filter Direct-ATS Jobs
              </span>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={handleReset} className="h-7 text-xs">
                  Reset
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <FilterSidebar
                filters={filters}
                onChange={setFilters}
                onReset={handleReset}
                hiddenTrapCount={trapCount}
                inDrawer
              />
            </div>
            <div className="border-t border-[rgba(255,255,255,0.09)] p-4">
              <Button
                variant="gradient"
                size="lg"
                className="w-full"
                onClick={() => setMobileFiltersOpen(false)}
              >
                Show {total} Matching Roles
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Quick Job Detail Preview Drawer / Modal */}
      <JobPreviewModal job={previewJob} onClose={() => setPreviewJob(null)} />
    </div>
  );
}
