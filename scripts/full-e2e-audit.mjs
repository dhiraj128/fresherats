/**
 * FresherATS Automated A-to-Z Production Audit Script
 * Run via: npm.cmd run audit:e2e (expects http://localhost:3000 running)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.AUDIT_BASE_URL || 'http://localhost:3000';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const raw of fs.readFileSync(filePath, 'utf-8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const eq = line.indexOf('=');
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.join(ROOT, 'apps', 'web', '.env.local'));
loadEnvFile(path.join(ROOT, '.env.local'));

const results = [];
function record(name, status, detail) {
  results.push({ name, status, detail });
  const icon = status === 'PASS' ? '[PASS]' : status === 'WARN' ? '[WARN]' : '[FAIL]';
  console.log(`${icon} ${name}: ${detail}`);
}

/**
 * Generates a minimal valid selectable-text %PDF-1.4 resume in memory.
 */
function buildSamplePdfBuffer() {
  const lines = [
    'Rohan Verma',
    'rohan.verma@vit-test.ac.in | +91 98111 22334 | Bengaluru, India',
    'https://linkedin.com/in/rohan-verma-test | https://github.com/rohan-verma-test',
    'EDUCATION',
    'B.Tech in Computer Science and Engineering, VIT Vellore (2022 - 2026) 8.9 CGPA',
    'EXPERIENCE',
    'Software Engineering Intern, CloudPeak Systems (May 2025 - Jul 2025)',
    '- Built REST APIs in Python and FastAPI serving 8K daily internal requests.',
    '- Wrote PostgreSQL queries and Redis caching to cut latency by 35 percent.',
    'PROJECTS',
    'DevPulse Analytics | React, TypeScript, Node.js, PostgreSQL, Docker',
    '- Developed real-time telemetry dashboard with WebSockets and Jest unit tests.',
    '- Containerized microservices with Docker and GitHub Actions CI/CD.',
    'SKILLS',
    'Languages: Python, TypeScript, JavaScript, SQL, C++',
    'Frameworks: React, Next.js, FastAPI, Node.js, Jest',
    'Tools: PostgreSQL, Redis, Docker, Git, Linux, Postman',
  ];

  const escapePdf = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const streamLines = [
    'BT',
    '/F1 10 Tf',
    '42 780 Td',
    '14 TL',
    ...lines.map((l, idx) => (idx === 0 ? `(${escapePdf(l)}) Tj` : `T* (${escapePdf(l)}) Tj`)),
    'ET',
  ].join('\n');

  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Length ${Buffer.byteLength(streamLines, 'utf-8')} >> stream\n${streamLines}\nendstream endobj`,
  ];

  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(body, 'utf-8'));
    body += `${obj}\n`;
  }
  const xrefPos = Buffer.byteLength(body, 'utf-8');
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body, 'utf-8');
}

function scanCodebaseForLegacyPricing() {
  const hits = [];
  const targets = [
    path.join(ROOT, 'apps', 'web', 'app'),
    path.join(ROOT, 'apps', 'web', 'components'),
    path.join(ROOT, 'apps', 'extension', 'src'),
    path.join(ROOT, 'packages', 'shared'),
  ];
  const badPatterns = [/₹99\b/, /\b99\/mo\b/, /\b3\/day\b/i, /3\/3 today/i, /3 tailored resumes\/day/i];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|mjs|css)$/.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf-8');
        for (const pat of badPatterns) {
          if (pat.test(text)) hits.push(`${path.relative(ROOT, full)} matches ${pat}`);
        }
      }
    }
  }
  for (const t of targets) {
    if (fs.existsSync(t)) walk(t);
  }
  return hits;
}

async function run() {
  console.log(`\n=== FRESHERATS A-TO-Z AUDIT (${BASE_URL}) ===\n`);

  // 1. Health endpoint checks
  try {
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    const health = await healthRes.json();
    for (const [k, v] of Object.entries(health.checks || {})) {
      record(`Health: ${k}`, v.status, v.detail);
    }
  } catch (err) {
    record('Health: /api/health', 'FAIL', err.message);
  }

  // 2. Jobs board egress, counts, non-India leaks, pagination, and preview
  let realJobId = null;
  try {
    const p1Res = await fetch(`${BASE_URL}/api/jobs?page=1&limit=24`);
    const p1 = await p1Res.json();
    const p2Res = await fetch(`${BASE_URL}/api/jobs?page=2&limit=24`);
    const p2 = await p2Res.json();

    const all = [...(p1.jobs || []), ...(p2.jobs || [])];
    const noJdLeak = all.every((j) => !('jd_text' in j));
    const uniqueCount = new Set(all.map((j) => j.id)).size;
    const indiaLeak = all.filter((j) =>
      /\bindiana\b|\bamer\b|san francisco|new york|,\s*(us|uk|it|de)\b/i.test(j.location || '')
    );

    record(
      'Jobs API (Supabase live)',
      p1.source === 'supabase' && p1.total > 40 ? 'PASS' : 'FAIL',
      `source=${p1.source}, verified=${p1.total}, traps=${p1.trapCount}`
    );
    record(
      'Jobs Egress & Pagination',
      noJdLeak && uniqueCount === all.length ? 'PASS' : 'FAIL',
      `jd_text_omitted=${noJdLeak}, fetched=${all.length}, unique=${uniqueCount}`
    );
    record(
      'Strict India/Global-Remote Filter',
      indiaLeak.length === 0 ? 'PASS' : 'FAIL',
      indiaLeak.length === 0 ? '0 non-India leaks detected' : `${indiaLeak.length} leaks found`
    );

    // Pick a technical fresher role for tailor test
    const techRole =
      all.find((j) => /engineer|developer|software|intern|data|analyst/i.test(j.title)) || all[0];
    realJobId = techRole?.id || null;

    if (realJobId) {
      const detailRes = await fetch(`${BASE_URL}/api/jobs/${realJobId}`);
      const detail = await detailRes.json();
      record(
        'Job Preview Detail API',
        detailRes.ok && detail?.job?.jd_text?.length > 40 ? 'PASS' : 'FAIL',
        `id=${realJobId}, jd_len=${detail?.job?.jd_text?.length ?? 0}`
      );
    }

    // Check key page routes return HTTP 200
    const routes = ['/', '/profile', '/tailor/custom', '/applications', '/extension', '/pricing', '/status', '/robots.txt', '/sitemap.xml'];
    const statuses = [];
    let allOk = true;
    for (const route of routes) {
      const r = await fetch(`${BASE_URL}${route}`);
      statuses.push(`${route}=${r.status}`);
      if (r.status !== 200) allOk = false;
    }
    record('All Routes HTTP 200', allOk ? 'PASS' : 'FAIL', statuses.join(', '));
  } catch (err) {
    record('Jobs & Routes', 'FAIL', err.message);
  }

  // 3. Extension zip + manifest v3 verification
  try {
    const zipRes = await fetch(`${BASE_URL}/downloads/fresherats-extension.zip`);
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    record(
      'Extension Zip Download',
      zipRes.status === 200 && zipBuf.length > 50000 ? 'PASS' : 'FAIL',
      `HTTP ${zipRes.status}, size=${zipBuf.length} bytes`
    );

    const manifest = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'apps', 'extension', 'dist', 'manifest.json'), 'utf-8')
    );
    const requiredHosts = [
      'greenhouse.io',
      'lever.co',
      'ashbyhq.com',
      'smartrecruiters.com',
      'workable.com',
      'recruitee.com',
      'myworkdayjobs.com',
    ];
    const hostJoined = (manifest.host_permissions || []).join(' ');
    const missingHosts = requiredHosts.filter((h) => !hostJoined.includes(h));
    const hasExtConnect =
      (manifest.externally_connectable?.matches || []).includes('http://localhost:3000/*') &&
      (manifest.externally_connectable?.matches || []).includes('https://*.vercel.app/*');
    record(
      'Extension Manifest V3 (7 ATS)',
      manifest.manifest_version === 3 && missingHosts.length === 0 && hasExtConnect ? 'PASS' : 'FAIL',
      `mv=${manifest.manifest_version}, missingHosts=${missingHosts.length}, externally_connectable=${hasExtConnect}`
    );
  } catch (err) {
    record('Extension Bundle', 'FAIL', err.message);
  }

  // 4. Legacy pricing sweep + /pricing rendered strings
  try {
    const legacyHits = scanCodebaseForLegacyPricing();
    record(
      'No Legacy ₹99 / 3-per-day Strings',
      legacyHits.length === 0 ? 'PASS' : 'FAIL',
      legacyHits.length === 0 ? '0 legacy strings across codebase' : legacyHits.join('; ')
    );

    const pricingHtml = await (await fetch(`${BASE_URL}/pricing`)).text();
    const hasNewTiers =
      pricingHtml.includes('149') &&
      pricingHtml.includes('399') &&
      pricingHtml.includes('599') &&
      pricingHtml.includes('Give 3, Get 3');
    record(
      'Pricing Page Tiers Render',
      hasNewTiers ? 'PASS' : 'FAIL',
      hasNewTiers ? '₹0, ₹149, ₹399, ₹599 + Referral card verified' : 'Missing expected pricing text'
    );
  } catch (err) {
    record('Pricing Audit', 'FAIL', err.message);
  }

  // 5. Real Authenticated End-to-End Resume Pipeline (temp Supabase user -> parse -> save -> tailor -> verify credit decrement -> cleanup)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && serviceKey && anonKey && !serviceKey.includes('your-')) {
    const email = `e2e-audit-${Date.now()}@fresherats.local`;
    const password = `AuditPass!${Date.now()}`;
    let tempUserId = null;

    try {
      // Unauthenticated guard check
      const unauthRes = await fetch(`${BASE_URL}/api/tailor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jdText: 'Sample JD text over twenty chars.' }),
      });
      record(
        'Auth Guard on /api/tailor',
        unauthRes.status === 401 ? 'PASS' : 'FAIL',
        `Unauthenticated POST returned HTTP ${unauthRes.status}`
      );

      // Create temp confirmed test user via Supabase Admin API
      const createUserRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: 'Rohan Verma' },
        }),
      });
      const createdUser = await createUserRes.json();
      tempUserId = createdUser.id;
      if (!tempUserId) throw new Error(`Admin user create failed: ${JSON.stringify(createdUser)}`);

      // Sign in to obtain real Supabase JWT
      const tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const tokenJson = await tokenRes.json();
      const jwt = tokenJson.access_token;
      if (!jwt) throw new Error('Could not obtain test JWT');

      const authHeaders = { Authorization: `Bearer ${jwt}` };

      // 5a. Real PDF upload -> POST /api/profile/parse (unpdf + live Gemini)
      const pdfBytes = buildSamplePdfBuffer();
      const form = new FormData();
      form.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'rohan-verma-resume.pdf');
      const parseRes = await fetch(`${BASE_URL}/api/profile/parse`, {
        method: 'POST',
        headers: authHeaders,
        body: form,
      });
      const parseJson = await parseRes.json();
      const parsedOk =
        parseRes.ok &&
        parseJson.usedFallback === false &&
        Boolean(parseJson.profile?.basics?.email);
      record(
        'PDF Parse (unpdf + live Gemini)',
        parsedOk ? 'PASS' : 'FAIL',
        `HTTP ${parseRes.status}, usedFallback=${parseJson.usedFallback}, extractedChars=${parseJson.extractedChars}, name=${parseJson.profile?.basics?.fullName}`
      );

      // 5b. PUT /api/profile -> Supabase persistence
      const saveRes = await fetch(`${BASE_URL}/api/profile`, {
        method: 'PUT',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: parseJson.profile }),
      });
      record(
        'Profile Persist (PUT /api/profile)',
        saveRes.ok ? 'PASS' : 'FAIL',
        `HTTP ${saveRes.status}`
      );

      // 5c. POST /api/tailor against real Supabase job ID + atomic credit decrement
      const tailorRes = await fetch(`${BASE_URL}/api/tailor`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: realJobId }),
      });
      const tailorJson = await tailorRes.json();
      const validTailor =
        tailorRes.ok &&
        tailorJson.usedFallback === false &&
        typeof tailorJson.tailored?.atsScoreAfter === 'number' &&
        tailorJson.freeCreditsRemaining === 2 &&
        Boolean(tailorJson.applicationId);
      record(
        'Tailor Engine (Gemini + Atomic Credit)',
        validTailor ? 'PASS' : 'FAIL',
        `HTTP ${tailorRes.status}, usedFallback=${tailorJson.usedFallback}, score=${tailorJson.tailored?.atsScoreBefore}->${tailorJson.tailored?.atsScoreAfter}, creditsLeft=${tailorJson.freeCreditsRemaining}`
      );

      // 5d. Verify application list + status update ('assessment')
      if (tailorJson.applicationId) {
        const patchRes = await fetch(`${BASE_URL}/api/applications`, {
          method: 'PATCH',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: tailorJson.applicationId, status: 'assessment' }),
        });
        record(
          'Application Status PATCH (assessment)',
          patchRes.ok ? 'PASS' : 'FAIL',
          `HTTP ${patchRes.status}`
        );
      }

      // 5e. Razorpay live order creation + HMAC invalid signature rejection checks
      const orderRes = await fetch(`${BASE_URL}/api/payments/create-order`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'placement_season' }),
      });
      const orderJson = await orderRes.json();
      if (orderJson.setupPending) {
        record(
          'Razorpay Create Order Handling',
          'WARN',
          'Graceful 503 setupPending (Razorpay keys pending in .env.local)'
        );
      } else {
        const orderOk =
          orderRes.status === 200 &&
          typeof orderJson.orderId === 'string' &&
          orderJson.orderId.startsWith('order_') &&
          orderJson.amount === 39900;
        record(
          'Razorpay Create Order (₹399)',
          orderOk ? 'PASS' : 'FAIL',
          `HTTP ${orderRes.status}, orderId=${orderJson.orderId}, amount=${orderJson.amount}`
        );

        // Verify HMAC SHA-256 strictly rejects tampered signature
        const badVerifyRes = await fetch(`${BASE_URL}/api/payments/verify`, {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpay_order_id: orderJson.orderId || 'order_invalid_test',
            razorpay_payment_id: 'pay_invalid_test',
            razorpay_signature: '0'.repeat(64),
            plan: 'placement_season',
          }),
        });
        const badVerifyJson = await badVerifyRes.json();
        record(
          'Razorpay HMAC Signature Rejection',
          badVerifyRes.status === 400 ? 'PASS' : 'FAIL',
          `Invalid signature returned HTTP ${badVerifyRes.status} (${badVerifyJson.error || 'rejected'})`
        );

        // Cleanup synthetic payment row created during audit
        if (orderJson.orderId && tempUserId) {
          await fetch(
            `${supabaseUrl}/rest/v1/payments?razorpay_order_id=eq.${encodeURIComponent(orderJson.orderId)}`,
            {
              method: 'DELETE',
              headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
            }
          ).catch(() => {});
        }
      }

      // 5f. Verify real @react-pdf/renderer vector %PDF- binary (> 2 KB)
      try {
        const pdfCheck = execSync(
          `npx.cmd --workspace=@fresher-ats/web tsx -e "import React from 'react'; import { renderToBuffer } from '@react-pdf/renderer'; import { AtsResumePdf } from '@fresher-ats/shared'; import { SAMPLE_MASTER_PROFILE, SAMPLE_APPLICATIONS } from './lib/sample-data'; renderToBuffer(React.createElement(AtsResumePdf, { profile: SAMPLE_MASTER_PROFILE, tailored: SAMPLE_APPLICATIONS[0].tailored_resume })).then((b) => { console.log(b.subarray(0,5).toString() + '|' + b.length); })"`,
          { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf-8' }
        ).trim();
        const [magic, sizeStr] = pdfCheck.split('\n').pop().split('|');
        const size = parseInt(sizeStr, 10);
        record(
          'Vector PDF Binary (@react-pdf/renderer)',
          magic === '%PDF-' && size > 2048 ? 'PASS' : 'FAIL',
          `header=${magic}, bytes=${size}`
        );
      } catch (err) {
        record(
          'Vector PDF Binary (@react-pdf/renderer)',
          'FAIL',
          `tsx render failed: ${err.message.slice(0, 120)}`
        );
      }
    } catch (err) {
      record('Authenticated E2E Pipeline', 'FAIL', err.message);
    } finally {
      if (tempUserId) {
        await fetch(`${supabaseUrl}/auth/v1/admin/users/${tempUserId}`, {
          method: 'DELETE',
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        }).catch(() => {});
      }
    }
  } else {
    record('Authenticated E2E Pipeline', 'FAIL', 'Missing Supabase admin env vars');
  }

  const fails = results.filter((r) => r.status === 'FAIL').length;
  const warns = results.filter((r) => r.status === 'WARN').length;
  const passes = results.filter((r) => r.status === 'PASS').length;
  console.log(`\n=== SUMMARY: ${passes} PASS | ${warns} WARN | ${fails} FAIL ===\n`);
  process.exit(fails > 0 ? 1 : 0);
}

run();
