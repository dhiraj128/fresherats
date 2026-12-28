'use client';

import React from 'react';
import { ShieldCheck, SlidersHorizontal, RotateCcw, Clock } from 'lucide-react';
import {
  ATS_DISPLAY_META,
  ATS_PLATFORMS,
  ROLE_CATEGORIES as SHARED_ROLE_CATEGORIES,
} from '@fresher-ats/shared';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface JobFilters {
  category: string;
  experience: string;
  location: string;
  ats: string;
  freshness: 'all' | '24h' | '3d' | '7d';
  hideTraps: boolean;
}

const ROLE_CATEGORIES = ['All', ...SHARED_ROLE_CATEGORIES];

const EXPERIENCE_LEVELS = [
  { value: 'all', label: 'All Entry-Level' },
  { value: 'intern', label: 'Internship' },
  { value: 'fresher', label: 'Fresher / New Grad' },
  { value: 'sde1', label: 'Junior / SDE 1' },
];

const LOCATIONS = [
  'All',
  'Bengaluru',
  'Hyderabad',
  'Pune',
  'Mumbai',
  'Chennai',
  'Gurugram',
  'Noida',
  'Kolkata',
  'Remote',
];

const FRESHNESS_OPTIONS: Array<{ value: JobFilters['freshness']; label: string }> = [
  { value: '24h', label: '24h' },
  { value: '3d', label: '3d' },
  { value: '7d', label: '7d' },
  { value: 'all', label: 'All' },
];

interface FilterSidebarProps {
  filters: JobFilters;
  onChange: (next: JobFilters) => void;
  onReset: () => void;
  hiddenTrapCount: number;
  categoryCounts: Record<string, number>;
  totalActiveAll: number;
  inDrawer?: boolean;
}

export function FilterSidebar({
  filters,
  onChange,
  onReset,
  hiddenTrapCount,
  categoryCounts,
  totalActiveAll,
  inDrawer = false,
}: FilterSidebarProps) {
  return (
    <aside
      className={cn(
        inDrawer
          ? 'w-full space-y-4'
          : 'glass-surface hidden h-fit w-[268px] shrink-0 rounded-xl p-4 lg:sticky lg:top-20 lg:block'
      )}
    >
      {!inDrawer ? (
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
            <SlidersHorizontal className="h-4 w-4 text-[#A78BFA]" />
            <span>Filters</span>
          </div>
          <Button variant="ghost" size="sm" onClick={onReset} className="h-7 px-2 text-[11px]">
            <RotateCcw className="h-3 w-3" />
            Reset
          </Button>
        </div>
      ) : null}

      {/* Emerald Hide 2+ Yr Traps Toggle (ON by default) */}
      <div className="mb-4 rounded-lg border border-[#34D399]/30 bg-[#064E3B]/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" />
            <span className="text-xs font-semibold text-[#34D399]">
              Hide 2+ Yr Traps
            </span>
          </div>
          <Switch
            checked={filters.hideTraps}
            onCheckedChange={(checked) =>
              onChange({ ...filters, hideTraps: checked })
            }
            aria-label="Hide 2+ Yr Traps"
          />
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#A7F3D0]/80">
          {filters.hideTraps
            ? `Filtering out ${hiddenTrapCount} roles requiring 2+ yrs or bonds.`
            : 'Showing all roles including flagged traps.'}
        </p>
      </div>

      {/* Freshness Filter */}
      <div className="mb-4">
        <label className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
          <Clock className="h-3 w-3" /> Freshness
        </label>
        <div className="grid grid-cols-4 gap-1">
          {FRESHNESS_OPTIONS.map((opt) => {
            const active = filters.freshness === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({ ...filters, freshness: opt.value })}
                className={cn(
                  'rounded-md border px-1.5 py-1.5 text-[10px] font-medium transition-colors',
                  active
                    ? 'border-[rgba(34,211,238,0.45)] bg-[rgba(34,211,238,0.16)] text-[#22D3EE]'
                    : 'border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.45)] text-[#94A3B8] hover:text-[#F8FAFC]'
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 8 Sectors with live DB counts */}
      <div className="mb-4">
        <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
          Sectors (8 Verified)
        </label>
        <div className="flex flex-col gap-0.5">
          {ROLE_CATEGORIES.map((cat) => {
            const active = filters.category === cat;
            const count = cat === 'All' ? totalActiveAll : (categoryCounts[cat] ?? 0);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onChange({ ...filters, category: cat })}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors',
                  active
                    ? 'bg-[rgba(99,102,241,0.18)] font-medium text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.4)]'
                    : 'text-[#94A3B8] hover:bg-[rgba(255,255,255,0.04)] hover:text-[#F8FAFC]'
                )}
              >
                <span className="truncate">{cat}</span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none',
                    active
                      ? 'bg-[rgba(99,102,241,0.35)] text-[#E0E7FF]'
                      : 'bg-[rgba(255,255,255,0.06)] text-[#94A3B8]'
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Experience */}
      <div className="mb-4">
        <label
          htmlFor={inDrawer ? 'drawer-exp' : 'filter-exp'}
          className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
        >
          Experience
        </label>
        <select
          id={inDrawer ? 'drawer-exp' : 'filter-exp'}
          value={filters.experience}
          onChange={(e) => onChange({ ...filters, experience: e.target.value })}
          className="dark-input h-9 w-full rounded-lg px-2.5 text-xs"
        >
          {EXPERIENCE_LEVELS.map((lvl) => (
            <option key={lvl.value} value={lvl.value} className="bg-[#090B14]">
              {lvl.label}
            </option>
          ))}
        </select>
      </div>

      {/* Location */}
      <div className="mb-4">
        <label
          htmlFor={inDrawer ? 'drawer-loc' : 'filter-loc'}
          className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
        >
          Location
        </label>
        <select
          id={inDrawer ? 'drawer-loc' : 'filter-loc'}
          value={filters.location}
          onChange={(e) => onChange({ ...filters, location: e.target.value })}
          className="dark-input h-9 w-full rounded-lg px-2.5 text-xs"
        >
          {LOCATIONS.map((loc) => (
            <option key={loc} value={loc} className="bg-[#090B14]">
              {loc === 'All' ? 'All India & Remote' : loc}
            </option>
          ))}
        </select>
      </div>

      {/* All 7 Direct ATS Sources */}
      <div>
        <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
          ATS Source (7 Direct)
        </label>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onChange({ ...filters, ats: 'all' })}
            className={cn(
              'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
              filters.ats === 'all'
                ? 'border-[rgba(99,102,241,0.45)] bg-[rgba(99,102,241,0.18)] text-[#F8FAFC]'
                : 'border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.45)] text-[#94A3B8] hover:text-[#F8FAFC]'
            )}
          >
            All
          </button>
          {ATS_PLATFORMS.map((src) => {
            const meta = ATS_DISPLAY_META[src];
            const active = filters.ats === src;
            return (
              <button
                key={src}
                type="button"
                onClick={() => onChange({ ...filters, ats: src })}
                style={
                  active
                    ? {
                        color: meta.color,
                        backgroundColor: meta.bg,
                        borderColor: meta.border,
                      }
                    : undefined
                }
                className={cn(
                  'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
                  active
                    ? 'shadow-sm'
                    : 'border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.45)] text-[#94A3B8] hover:text-[#F8FAFC]'
                )}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
