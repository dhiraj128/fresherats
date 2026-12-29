import type { Job } from '@fresher-ats/shared';
import { SUPPORT_EMAIL } from '@/lib/support-config';

/**
 * Single direct HTTP-200 canonical production host.
 * Bare apex `https://fresherats.in` returns 308 Permanent Redirect -> `https://www.fresherats.in`.
 */
export const SITE_URL = 'https://www.fresherats.in';
export const SITE_NAME = 'FresherATS';
export const DEFAULT_TITLE =
  'FresherATS — Verified Fresher Jobs & Internships | Direct Company Career Pages';
export const DEFAULT_DESCRIPTION =
  'Browse verified fresher, 0–1 year, graduate, and internship jobs in India & Remote directly from official company ATS career pages (Greenhouse, Lever, Ashby, SmartRecruiters, Workday). Zero aggregators, no middlemen — Software, Data & Analytics, AI/ML, DevOps, Product, Finance, Business/Ops & Core Engineering.';

export function absoluteUrl(path = '/'): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return cleanPath === '/' ? SITE_URL : `${SITE_URL}${cleanPath}`;
}

export interface JobCategoryPageDef {
  slug: string;
  label: string;
  shortLabel: string;
  h1: string;
  title: string;
  description: string;
  intro: string;
  filterType: 'category' | 'intern' | 'remote';
  filterValue: string;
  relatedSlugs: string[];
}

export const JOB_CATEGORY_PAGES: JobCategoryPageDef[] = [
  {
    slug: 'software-engineer-freshers',
    label: 'Software Engineering',
    shortLabel: 'Software Engineer',
    h1: 'Software Engineer Fresher Jobs (India & Remote)',
    title: 'Software Engineer Fresher Jobs (0–1 Yr) — Direct ATS Links',
    description:
      'Verified fresher SDE, backend, frontend, and full-stack openings in India & Remote directly from company ATS career pages (Greenhouse, Lever, Ashby, Workday). No aggregators.',
    intro:
      'Built for CS/IT graduates and 0–1 year developers targeting product teams in India and Remote. Every Apply Direct link opens the employer’s official ATS career page with zero middlemen.',
    filterType: 'category',
    filterValue: 'Software Engineering',
    relatedSlugs: ['data-analyst-freshers', 'ai-ml-freshers', 'cloud-devops-qa-freshers', 'internships-india'],
  },
  {
    slug: 'data-analyst-freshers',
    label: 'Data & Analytics',
    shortLabel: 'Data & Analytics',
    h1: 'Data Analyst & Business Intelligence Fresher Jobs',
    title: 'Data Analyst Fresher Jobs in India & Remote — Direct Career Pages',
    description:
      'Apply directly to verified entry-level Data Analyst, BI, SQL, and Analytics Engineer roles in India & Remote on official company career pages.',
    intro:
      'For graduates skilled in SQL, Python, Excel, Tableau, or Power BI looking for verified 0–1 year analytics roles. All listings link directly to official company ATS portals.',
    filterType: 'category',
    filterValue: 'Data & Analytics',
    relatedSlugs: ['ai-ml-freshers', 'software-engineer-freshers', 'finance-risk-freshers', 'business-ops-marketing-freshers'],
  },
  {
    slug: 'ai-ml-freshers',
    label: 'AI & ML',
    shortLabel: 'AI & ML',
    h1: 'AI, Machine Learning & Data Science Fresher Jobs',
    title: 'AI & ML Fresher Jobs (India & Remote) — Direct Company ATS',
    description:
      'Verified entry-level AI/ML, Generative AI, NLP, and Data Science jobs for freshers and recent graduates directly from official employer ATS boards.',
    intro:
      'Curated for freshers, M.Tech/B.Tech graduates, and research-focused interns pursuing applied ML and AI engineering roles. Every application goes straight to the company’s ATS.',
    filterType: 'category',
    filterValue: 'AI & ML',
    relatedSlugs: ['data-analyst-freshers', 'software-engineer-freshers', 'cloud-devops-qa-freshers', 'remote-fresher-jobs'],
  },
  {
    slug: 'cloud-devops-qa-freshers',
    label: 'Cloud, DevOps & QA',
    shortLabel: 'Cloud, DevOps & QA',
    h1: 'Cloud, DevOps, SRE & QA Automation Fresher Jobs',
    title: 'Cloud, DevOps & QA Fresher Jobs in India — Direct ATS',
    description:
      'Verified 0–1 year DevOps, Cloud Engineer, SRE, SDET, and QA Automation roles directly from Greenhouse, Lever, Ashby, SmartRecruiters & Workday.',
    intro:
      'Designed for graduates entering infrastructure, cloud platforms, reliability, or automated testing teams. All roles link directly to official company career portals with 2+ yr traps filtered out.',
    filterType: 'category',
    filterValue: 'Cloud, DevOps & QA',
    relatedSlugs: ['software-engineer-freshers', 'core-engineering-freshers', 'ai-ml-freshers', 'remote-fresher-jobs'],
  },
  {
    slug: 'product-design-freshers',
    label: 'Product & Design',
    shortLabel: 'Product & Design',
    h1: 'Associate Product Manager & UI/UX Design Fresher Jobs',
    title: 'Product Management & UI/UX Fresher Jobs — Direct Career Pages',
    description:
      'Browse verified APM, Product Analyst, UI/UX Designer, and Product Research roles for freshers and interns directly from company ATS pages.',
    intro:
      'For aspiring product managers, product analysts, and UI/UX designers seeking entry-level opportunities at real product companies. Links take you directly to the employer’s official ATS.',
    filterType: 'category',
    filterValue: 'Product & Design',
    relatedSlugs: ['business-ops-marketing-freshers', 'software-engineer-freshers', 'data-analyst-freshers', 'internships-india'],
  },
  {
    slug: 'finance-risk-freshers',
    label: 'Finance, Risk & Legal',
    shortLabel: 'Finance & Risk',
    h1: 'Finance, Risk, Accounting & Legal Fresher Jobs',
    title: 'Finance, Risk & Legal Fresher Jobs in India — Direct ATS Links',
    description:
      'Verified entry-level Financial Analyst, Risk Operations, Audit, Compliance, and Legal graduate openings directly from official company career pages.',
    intro:
      'Built for B.Com, BBA, MBA, Economics, CA/CFA-track, and Law graduates seeking verified 0–1 year roles. Every listing opens the employer’s direct ATS application page.',
    filterType: 'category',
    filterValue: 'Finance, Risk & Legal',
    relatedSlugs: ['business-ops-marketing-freshers', 'data-analyst-freshers', 'internships-india', 'remote-fresher-jobs'],
  },
  {
    slug: 'business-ops-marketing-freshers',
    label: 'Business, Ops & Marketing',
    shortLabel: 'Business & Ops',
    h1: 'Business Analyst, Operations & Marketing Fresher Jobs',
    title: 'Business, Ops & Marketing Fresher Jobs India — Direct ATS',
    description:
      'Apply directly to verified fresher roles in Business Operations, Growth, Marketing, Customer Success, and Strategy from official company career pages.',
    intro:
      'Curated for freshers across MBA, BBA, Commerce, and Engineering backgrounds targeting operations, growth, and commercial teams. Zero aggregators — apply directly on company ATS portals.',
    filterType: 'category',
    filterValue: 'Business, Ops & Marketing',
    relatedSlugs: ['finance-risk-freshers', 'product-design-freshers', 'data-analyst-freshers', 'remote-fresher-jobs'],
  },
  {
    slug: 'core-engineering-freshers',
    label: 'Core Engineering & Internships',
    shortLabel: 'Core Engineering',
    h1: 'Core Engineering & Graduate Trainee Fresher Jobs',
    title: 'Core Engineering & GET Fresher Jobs India — Direct Company ATS',
    description:
      'Verified Mechanical, Electrical, Electronics, Hardware, Embedded, and Graduate Engineer Trainee (GET) openings directly from official company career pages.',
    intro:
      'For core engineering graduates and trainees looking for verified 0–1 year roles across hardware, embedded systems, energy, and manufacturing firms. Links go directly to official ATS portals.',
    filterType: 'category',
    filterValue: 'Core Engineering & Internships',
    relatedSlugs: ['internships-india', 'cloud-devops-qa-freshers', 'software-engineer-freshers', 'remote-fresher-jobs'],
  },
  {
    slug: 'internships-india',
    label: 'Internships (India)',
    shortLabel: 'Internships',
    h1: 'Verified Internships in India — Direct Company Career Pages',
    title: 'Internships in India (2025/2026 Batches) — Direct ATS Links',
    description:
      'Discover live software, data, AI/ML, product, finance, operations, and core engineering internships in India directly from official company ATS career pages.',
    intro:
      'Built for college students and recent graduates searching for verified paid internships across Bengaluru, Hyderabad, Pune, Mumbai, NCR, Chennai, and Remote India — direct to employer ATS links.',
    filterType: 'intern',
    filterValue: 'intern',
    relatedSlugs: ['software-engineer-freshers', 'data-analyst-freshers', 'core-engineering-freshers', 'remote-fresher-jobs'],
  },
  {
    slug: 'remote-fresher-jobs',
    label: 'Remote Fresher Jobs',
    shortLabel: 'Remote Jobs',
    h1: 'Remote Fresher Jobs & Internships (India Eligible)',
    title: 'Remote Fresher Jobs & Internships — Direct Company ATS Links',
    description:
      'Browse verified work-from-home and remote entry-level jobs & internships open to Indian freshers directly from Greenhouse, Lever, Ashby, SmartRecruiters & Workday.',
    intro:
      'For graduates and interns preferring distributed or work-from-home roles across engineering, analytics, operations, finance, and design. Every link opens the employer’s official ATS page.',
    filterType: 'remote',
    filterValue: 'remote',
    relatedSlugs: ['software-engineer-freshers', 'ai-ml-freshers', 'business-ops-marketing-freshers', 'internships-india'],
  },
];

export const JOB_CATEGORY_MAP: Record<string, JobCategoryPageDef> = Object.fromEntries(
  JOB_CATEGORY_PAGES.map((c) => [c.slug, c])
);

export function buildOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/logo-512.png`,
    description:
      'Direct-ATS job board listing verified fresher, 0–1 year, graduate, and internship jobs in India & Remote directly from official company career pages.',
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: SUPPORT_EMAIL,
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
  };
}

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

function stripHtmlForSchema(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildJobPostingJsonLd(job: Job, canonicalUrl: string) {
  if (!job.is_active) return null;

  const rawDate = job.posted_at || job.created_at || job.last_seen_at;
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const datePosted =
    parsedDate && Number.isFinite(parsedDate.getTime())
      ? parsedDate.toISOString()
      : new Date().toISOString();

  const cleanDesc = stripHtmlForSchema(job.jd_text || '').slice(0, 4800);
  const description =
    cleanDesc.length >= 40
      ? cleanDesc
      : `${job.title} at ${job.company_name} (${job.location}). Apply directly via the official ${job.ats_type} company career page listed on FresherATS.`;

  const isIntern = /\bintern\b|\binternship\b/i.test(job.title);
  const locality = (job.location || 'India').split(',')[0].trim() || 'India';

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description,
    identifier: {
      '@type': 'PropertyValue',
      name: job.company_name,
      value: job.external_id || job.id,
    },
    datePosted,
    employmentType: isIntern ? 'INTERN' : 'FULL_TIME',
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company_name,
    },
    directApply: true,
    url: job.apply_url || canonicalUrl,
  };

  if (job.is_remote || /\bremote\b/i.test(job.location || '')) {
    schema.jobLocationType = 'TELECOMMUTE';
    schema.applicantLocationRequirements = {
      '@type': 'Country',
      name: 'India',
    };
  } else {
    schema.jobLocation = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: locality,
        addressCountry: 'IN',
      },
    };
  }

  return schema;
}
