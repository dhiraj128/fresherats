# FresherATS — Direct-ATS Job Platform & AI Resume Co-Pilot

Monorepo implementing the Midnight Obsidian (`#090B14`) dark-first FresherATS blueprint.

## Modules

- `packages/shared` — Single source of truth for `MasterProfile`, `TailoredResume`, `Job` TypeScript contracts, deterministic ATS keyword scoring (`ats-scorer.ts`), and the 1-page vector `@react-pdf/renderer` template (`AtsResumePdf.tsx`).
- `apps/web` — Next.js 15 App Router web app & API (`/` job board, `/profile` PDF importer & editor, `/tailor/[jobId]` & `/tailor/custom` split-screen studio, `/applications` vault, `/extension` pairing hub, `/pricing`).
- `apps/extension` — Manifest V3 Chrome Extension Side Panel (Vite + React + CRXJS) with `Scan`, `ATS PDF` (shared vector template + `DataTransfer` auto-attach), and `Autofill` adapters for Greenhouse, Lever, Ashby, and generic forms.
- `services/job-scraper` — Python worker fetching public Greenhouse, Lever, and Ashby boards from 54 seeded India-hiring companies, filtering entry-level roles, detecting 2+ yr traps, and pruning closed URLs via `.github/workflows/sync-jobs.yml` (`0 1,13 * * *` UTC).
- `supabase/migrations/001_initial_schema.sql` — All 5 PostgreSQL tables (`profiles`, `company_sources`, `jobs`, `applications`, `usage_logs`), indexes, and strict RLS policies.

## Local Development (Zero-Key Fallback Mode Included)

```bash
npm install
npm run dev        # Starts apps/web on http://localhost:3000
npm run build:ext  # Outputs loadable Manifest V3 bundle at apps/extension/dist
```

## Going Live — Environment Variables

Paste live keys into `apps/web/.env.local` (and Vercel Project Settings):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
- `NEXT_PUBLIC_EXTENSION_ID`

Add GitHub Actions repository secrets for `services/job-scraper`:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
