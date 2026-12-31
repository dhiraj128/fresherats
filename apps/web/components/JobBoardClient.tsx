'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Search,
  FileText,
  ShieldAlert,
  SlidersHorizontal,
  X,
  Puzzle,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
} from 'lucide-react';
import type { JobListItem, StudentReview } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { FilterSidebar, type JobFilters } from '@/components/FilterSidebar';
import { JobCard, JobCardSkeleton } from '@/components/JobCard';
import { JobPreviewModal } from '@/components/JobPreviewModal';
import { OutreachDrawer } from '@/components/OutreachDrawer';
import { StudentReviewsSection } from '@/components/StudentReviewsSection';
import { useAuth } from '@/components/AuthProvider';

interface JobBoardClientProps {
  initialJobs: JobListItem[];
  initialTotalActive: number;
  initialTrapCount: number;
  initialCategoryCounts: Record<string, number>;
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

function buildPageWindow(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (current < totalPages - 2) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export function JobBoardClient({
  initialJobs,
  initialTotalActive,
  initialTrapCount,
  initialCategoryCounts,
  initialHasMore: _initialHasMore,
  dataSource,
  initialReviews,
  initialReviewCount,
  initialAvgRating,
}: JobBoardClientProps) {
  const [query, setQuery] = useState('');
  const [heroLocation, setHeroLocation] = useState('All');
  const [filters, setFilters] = useState<JobFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<'newest' | 'company_asc'>('newest');
  const [jobs, setJobs] = useState<JobListItem[]>(initialJobs);
  const [total, setTotal] = useState<number>(initialTotalActive);
  const [totalActiveAll, setTotalActiveAll] = useState<number>(() =>
    Object.values(initialCategoryCounts).reduce((sum, n) => sum + n, 0) || initialTotalActive
  );
  const [categoryCounts, setCategoryCounts] =
    useState<Record<string, number>>(initialCategoryCounts);
  const [trapCount, setTrapCount] = useState<number>(initialTrapCount);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(() =>
    Math.max(1, Math.ceil(initialTotalActive / PAGE_SIZE))
  );
  const [loading, setLoading] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { user, setTrial, openUpgradeModal } = useAuth();
  const [previewJob, setPreviewJob] = useState<JobListItem | null>(null);
  const [outreachJob, setOutreachJob] = useState<JobListItem | null>(null);
  const [applyToast, setApplyToast] = useState<{
    appId: string;
    companyName: string;
    jobTitle: string;
    markedApplied: boolean;
  } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const firstFetchSkipped = useRef(false);
  const boardTopRef = useRef<HTMLDivElement | null>(null);

  // Hydrate initial filters & page from URL query params (shareable links) + OAuth error banner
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
    const urlSort = sp.get('sort') === 'company_asc' ? 'company_asc' : 'newest';
    const urlPage = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1);

    const hasUrlFilters =
      Boolean(urlQ) ||
      urlCat !== 'All' ||
      urlExp !== 'all' ||
      urlLoc !== 'All' ||
      urlAts !== 'all' ||
      urlFresh !== 'all' ||
      urlHideTraps === 'false' ||
      urlSort !== 'newest' ||
      urlPage > 1;

    if (hasUrlFilters) {
      setQuery(urlQ);
      setHeroLocation(urlLoc);
      setSort(urlSort);
      setPage(urlPage);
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

  const syncUrlParams = useCallback(
    (
      searchText: string,
      nextFilters: JobFilters,
      nextSort: 'newest' | 'company_asc',
      nextPage: number
    ) => {
      const sp = new URLSearchParams();
      if (searchText.trim()) sp.set('q', searchText.trim());
      if (nextFilters.category !== 'All') sp.set('category', nextFilters.category);
      if (nextFilters.experience !== 'all') sp.set('experience', nextFilters.experience);
      if (nextFilters.location !== 'All') sp.set('location', nextFilters.location);
      if (nextFilters.ats !== 'all') sp.set('ats', nextFilters.ats);
      if (nextFilters.freshness !== 'all') sp.set('freshness', nextFilters.freshness);
      if (!nextFilters.hideTraps) sp.set('hideTraps', 'false');
      if (nextSort !== 'newest') sp.set('sort', nextSort);
      if (nextPage > 1) sp.set('page', String(nextPage));

      const qs = sp.toString();
      const target = qs ? `/?${qs}` : '/';
      window.history.replaceState(null, '', target);
    },
    []
  );

  const fetchJobs = useCallback(
    async (
      searchText: string,
      nextFilters: JobFilters,
      nextSort: 'newest' | 'company_asc',
      targetPage: number,
      scrollToTop = false
    ) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set('q', searchText.trim());
        if (nextFilters.category !== 'All') params.set('category', nextFilters.category);
        if (nextFilters.experience !== 'all') params.set('experience', nextFilters.experience);
        if (nextFilters.location !== 'All') params.set('location', nextFilters.location);
        if (nextFilters.ats !== 'all') params.set('ats', nextFilters.ats);
        if (nextFilters.freshness !== 'all') params.set('freshness', nextFilters.freshness);
        params.set('sort', nextSort);
        params.set('hideTraps', String(nextFilters.hideTraps));
        params.set('page', String(targetPage));
        params.set('limit', String(PAGE_SIZE));

        const res = await fetch(`/api/jobs?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          jobs: JobListItem[];
          total: number;
          totalActiveAll?: number;
          trapCount: number;
          categoryCounts?: Record<string, number>;
          totalPages?: number;
        };

        setJobs(data.jobs);
        setTotal(data.total);
        setTrapCount(data.trapCount);
        if (data.categoryCounts) {
          setCategoryCounts(data.categoryCounts);
        }
        if (typeof data.totalActiveAll === 'number') {
          setTotalActiveAll(data.totalActiveAll);
        }
        setTotalPages(data.totalPages ?? Math.max(1, Math.ceil(data.total / PAGE_SIZE)));
        setPage(targetPage);
        if (scrollToTop && boardTopRef.current) {
          boardTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } finally {
        setLoading(false);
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
    syncUrlParams(query, filters, sort, page);
    const timer = setTimeout(() => {
      void fetchJobs(query, filters, sort, page, false);
    }, 220);
    return () => clearTimeout(timer);
  }, [filters, query, sort, page, hydrated, fetchJobs, syncUrlParams]);

  const handleFilterChange = useCallback((next: JobFilters) => {
    setPage(1);
    setFilters(next);
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const nextFilters = { ...filters, location: heroLocation };
    firstFetchSkipped.current = true;
    setPage(1);
    setFilters(nextFilters);
    syncUrlParams(query, nextFilters, sort, 1);
    void fetchJobs(query, nextFilters, sort, 1, false);
  };

  const handlePageSelect = (targetPage: number) => {
    if (targetPage < 1 || targetPage > totalPages || targetPage === page) return;
    firstFetchSkipped.current = true;
    setPage(targetPage);
    syncUrlParams(query, filters, sort, targetPage);
    void fetchJobs(query, filters, sort, targetPage, true);
  };

  const handleReset = () => {
    firstFetchSkipped.current = true;
    setQuery('');
    setHeroLocation('All');
    setSort('newest');
    setPage(1);
    setFilters(DEFAULT_FILTERS);
    window.history.replaceState(null, '', '/');
    void fetchJobs('', DEFAULT_FILTERS, 'newest', 1, false);
  };

  const handleApplyDirect = useCallback(
    async (job: JobListItem) => {
      if (!user) return;
      try {
        const res = await fetch('/api/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jobId: job.id,
            companyName: job.company_name,
            jobTitle: job.title,
            applyUrl: job.apply_url,
            status: 'saved',
            dedupe: true,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const appId = data?.application?.id;
        if (!appId) return;
        setApplyToast({
          appId,
          companyName: job.company_name,
          jobTitle: job.title,
          markedApplied: data.application.status === 'applied',
        });
      } catch {
        // Non-blocking auto-log
      }
    },
    [user]
  );

  const handleMarkToastApplied = async () => {
    if (!applyToast) return;
    const res = await fetch('/api/applications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: applyToast.appId, status: 'applied' }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok) {
      if (data?.trial) setTrial(data.trial);
      setApplyToast((prev) => (prev ? { ...prev, markedApplied: true } : null));
    } else if (res.status === 403 && data?.code === 'TRIAL_LIMIT_REACHED') {
      if (data?.trial) setTrial(data.trial);
      openUpgradeModal({ reason: data.reason, message: data.error });
    }
  };

  const activeFilterCount =
    (filters.category !== 'All' ? 1 : 0) +
    (filters.experience !== 'all' ? 1 : 0) +
    (filters.location !== 'All' ? 1 : 0) +
    (filters.ats !== 'all' ? 1 : 0) +
    (filters.freshness !== 'all' ? 1 : 0) +
    (!filters.hideTraps ? 1 : 0);

  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = total === 0 ? 0 : (page - 1) * PAGE_SIZE + jobs.length;
  const pageWindow = buildPageWindow(page, totalPages);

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
          <span className="font-mono">{totalActiveAll}</span>
          <span>Live Direct-ATS Fresher Roles</span>
          {dataSource === 'local' ? (
            <span className="ml-1 rounded bg-[rgba(9,11,20,0.45)] px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8]">
              DEMO SEED
            </span>
          ) : null}
        </div>

        <h1 className="font-heading text-3xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-5xl sm:leading-[1.12]">
          Verified Fresher Jobs &amp; Internships{' '}
          <span className="brand-gradient-text">Directly From Company Career Pages</span>
        </h1>

        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
          Browse 0–1 year, graduate &amp; internship openings across India &amp; Remote directly
          from Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee &amp; Workday —
          zero aggregators, no middlemen.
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
              onChange={(e) => {
                setPage(1);
                setQuery(e.target.value);
              }}
              placeholder="Search role, company, or sector..."
              className="dark-input h-10 w-full rounded-lg border-transparent bg-transparent pl-9 pr-3 text-sm focus:border-transparent focus:shadow-none"
            />
          </div>
          <select
            aria-label="Location filter"
            value={heroLocation}
            onChange={(e) => {
              const loc = e.target.value;
              setHeroLocation(loc);
              setPage(1);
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
          <span>Optional tools:</span>
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            <FileText className="h-3.5 w-3.5 text-[#A78BFA]" />
            Master Resume
          </Link>
          <span>•</span>
          <Link href="/tailor/custom" className="text-[#94A3B8] hover:text-[#F8FAFC]">
            Resume Studio →
          </Link>
          <span>•</span>
          <Link
            href="/dashboard"
            data-testid="home-career-analytics-link"
            className="text-[#C7D2FE] hover:text-[#F8FAFC]"
          >
            Career Analytics
          </Link>
          <span className="hidden lg:inline">•</span>
          <Link
            href="/extension"
            className="hidden items-center gap-1.5 text-[#22D3EE] hover:brightness-110 lg:inline-flex"
          >
            <Puzzle className="h-3.5 w-3.5" />
            Chrome Extension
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
      <div ref={boardTopRef} className="flex flex-col gap-6 scroll-mt-24 lg:flex-row">
        <FilterSidebar
          filters={filters}
          onChange={handleFilterChange}
          onReset={handleReset}
          hiddenTrapCount={trapCount}
          categoryCounts={categoryCounts}
          totalActiveAll={totalActiveAll}
        />

        <main className="min-w-0 flex-1">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#94A3B8]">
              Showing{' '}
              <span className="font-mono font-semibold text-[#F8FAFC]">
                {rangeStart}–{rangeEnd}
              </span>{' '}
              of{' '}
              <span className="font-mono font-semibold text-[#F8FAFC]">{total}</span>{' '}
              direct-ATS roles
              {filters.hideTraps && trapCount > 0 ? (
                <span className="ml-2 inline-flex items-center gap-1 text-[#34D399]">
                  • {trapCount} hidden 2+ yr traps excluded
                </span>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              {loading ? (
                <span className="font-mono text-[11px] text-[#22D3EE]">Updating...</span>
              ) : null}
              <label
                htmlFor="job-sort"
                className="inline-flex items-center gap-1 text-[11px] text-[#64748B]"
              >
                <ArrowUpDown className="h-3 w-3" />
                <span className="hidden sm:inline">Sort</span>
              </label>
              <select
                id="job-sort"
                value={sort}
                onChange={(e) => {
                  const nextSort =
                    e.target.value === 'company_asc' ? 'company_asc' : 'newest';
                  setPage(1);
                  setSort(nextSort);
                }}
                className="dark-input h-8 rounded-lg px-2.5 text-[11px]"
              >
                <option value="newest" className="bg-[#090B14]">Newest First</option>
                <option value="company_asc" className="bg-[#090B14]">Company A–Z</option>
              </select>
            </div>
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
                  <JobCard
                    key={job.id}
                    job={job}
                    onPreview={setPreviewJob}
                    onOutreach={setOutreachJob}
                    onApplyDirect={(j) => void handleApplyDirect(j)}
                  />
                ))}
              </div>

              {totalPages > 1 ? (
                <nav
                  aria-label="Job results pagination"
                  className="mt-8 flex flex-col items-center justify-between gap-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(15,19,34,0.6)] px-4 py-3 sm:flex-row"
                >
                  <p className="font-mono text-[11px] text-[#94A3B8]">
                    Page <span className="font-semibold text-[#F8FAFC]">{page}</span> of{' '}
                    <span className="font-semibold text-[#F8FAFC]">{totalPages}</span>
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || loading}
                      onClick={() => handlePageSelect(page - 1)}
                      className="h-8 gap-1 px-2.5 text-xs"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </Button>
                    {pageWindow.map((item, idx) =>
                      item === 'ellipsis' ? (
                        <span
                          key={`el-${idx}`}
                          className="px-1.5 font-mono text-xs text-[#64748B]"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handlePageSelect(item)}
                          disabled={loading}
                          aria-current={item === page ? 'page' : undefined}
                          className={`h-8 min-w-[32px] rounded-md border px-2 font-mono text-xs transition-colors ${
                            item === page
                              ? 'border-[rgba(99,102,241,0.6)] bg-[rgba(99,102,241,0.22)] font-semibold text-[#F8FAFC]'
                              : 'border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.5)] text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages || loading}
                      onClick={() => handlePageSelect(page + 1)}
                      className="h-8 gap-1 px-2.5 text-xs"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </nav>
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
      {mobileFiltersOpen && typeof document !== 'undefined' ? createPortal(
        <div
          className="fixed inset-0 z-[85] flex items-end bg-black/75 backdrop-blur-sm lg:hidden"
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
                onChange={handleFilterChange}
                onReset={handleReset}
                hiddenTrapCount={trapCount}
                categoryCounts={categoryCounts}
                totalActiveAll={totalActiveAll}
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
        </div>,
        document.body
      ) : null}

      {/* Quick Job Detail Preview Drawer / Modal */}
      <JobPreviewModal job={previewJob} onClose={() => setPreviewJob(null)} />

      {/* AI Outreach Slide-Over Drawer (LinkedIn Referral DM + Cold Recruiter Email) */}
      <OutreachDrawer job={outreachJob} onClose={() => setOutreachJob(null)} />

      {/* Non-intrusive Auto-Track Toast when clicking Apply Direct */}
      {applyToast && typeof document !== 'undefined' ? createPortal(
        <div
          role="status"
          data-testid="apply-logged-toast"
          className="glass-surface fixed bottom-5 left-1/2 z-[85] flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#34D399]/40 bg-[#0B1220]/95 px-4 py-3 text-xs shadow-[0_16px_40px_rgba(0,0,0,0.8)]"
        >
          <span className="text-[#E2E8F0]">
            {applyToast.markedApplied
              ? `Marked Applied: ${applyToast.companyName}`
              : `Logged to Applications — ${applyToast.companyName}`}
          </span>
          <div className="flex items-center gap-2">
            {!applyToast.markedApplied ? (
              <button
                type="button"
                onClick={() => void handleMarkToastApplied()}
                className="rounded-md border border-[#34D399]/40 bg-[#10B981]/20 px-2.5 py-1 font-semibold text-[#6EE7B7] hover:bg-[#10B981]/30"
              >
                Mark as Applied
              </button>
            ) : null}
            <Link
              href="/applications"
              className="rounded-md border border-[rgba(34,211,238,0.4)] bg-[#06B6D4]/15 px-2.5 py-1 font-semibold text-[#67E8F9] hover:bg-[#06B6D4]/25"
            >
              View Tracker
            </Link>
            <button
              type="button"
              onClick={() => setApplyToast(null)}
              aria-label="Dismiss notification"
              className="text-[#94A3B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
