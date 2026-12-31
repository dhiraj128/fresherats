'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Puzzle,
  CheckCircle2,
  AlertCircle,
  Link2,
  ShieldCheck,
  FileDown,
  Wand2,
  Download,
  RefreshCw,
  FolderOpen,
  Chrome,
  XCircle,
  Loader2,
} from 'lucide-react';
import type { MasterProfile } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/AuthProvider';
import { UnifiedProfileEditor } from '@/components/UnifiedProfileEditor';

type HandshakeState =
  | 'checking'
  | 'not_installed'
  | 'installed_signed_out'
  | 'connected_synced';

interface ChromeRuntimeLike {
  runtime?: {
    sendMessage?: (
      extensionId: string,
      message: unknown,
      callback?: (response: Record<string, unknown> | undefined) => void
    ) => void;
    lastError?: { message?: string };
  };
}

const PROD_API_BASE = 'https://www.fresherats.in';

function normalizeApiBaseUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return PROD_API_BASE;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.endsWith('.vercel.app')) return PROD_API_BASE;
    if ((host === 'localhost' || host === '127.0.0.1') && parsed.port === '3000') {
      return `http://${host}:3000`;
    }
    if (parsed.protocol === 'https:') return parsed.origin;
  } catch {
    // Fallback to canonical production URL
  }
  return PROD_API_BASE;
}

export default function ExtensionConnectPage() {
  const { user, loading: authLoading, signInWithGoogle, isConfigured } = useAuth();
  const [handshake, setHandshake] = useState<HandshakeState>('checking');
  const [statusDetail, setStatusDetail] = useState<string>(
    'Checking live handshake with the FresherATS Chrome Extension...'
  );
  const [extVersion, setExtVersion] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [autoSyncRequested, setAutoSyncRequested] = useState(false);
  const autoSyncTriggered = useRef(false);

  const extensionId = (process.env.NEXT_PUBLIC_EXTENSION_ID ?? '').trim();
  const isValidIdFormat = /^[a-p]{32}$/.test(extensionId);
  const chromeStoreUrl = (process.env.NEXT_PUBLIC_CHROME_STORE_URL ?? '').trim();
  const hasChromeStoreUrl = /^https?:\/\//i.test(chromeStoreUrl);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('autosync') === '1') {
      setAutoSyncRequested(true);
    }
  }, []);

  const performSync = useCallback(async () => {
    if (!user && isConfigured) {
      await signInWithGoogle('/extension?autosync=1');
      return;
    }

    const chromeApi = (window as unknown as { chrome?: ChromeRuntimeLike }).chrome;
    if (!isValidIdFormat || !chromeApi?.runtime?.sendMessage) {
      setHandshake('not_installed');
      setStatusDetail(
        !isValidIdFormat
          ? 'NEXT_PUBLIC_EXTENSION_ID is missing or invalid (expected 32 lowercase letters a-p).'
          : 'Chrome extension messaging API unavailable. Open this page in Google Chrome after loading the unpacked extension.'
      );
      return;
    }

    setSyncing(true);
    try {
      let masterProfile: MasterProfile | null = null;
      try {
        const res = await fetch('/api/profile', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          masterProfile = (data?.profile as MasterProfile) ?? null;
        }
      } catch {
        // Proceed with session token sync even if profile fetch hiccups
      }

      chromeApi.runtime.sendMessage(
        extensionId,
        {
          type: 'SYNC_SESSION',
          session: {
            apiBaseUrl: normalizeApiBaseUrl(window.location.origin),
            accessToken: user?.accessToken ?? null,
            userId: user?.id ?? '',
            userEmail: user?.email ?? '',
            email: user?.email ?? '',
            masterProfile,
          },
        },
        (resp) => {
          setSyncing(false);
          const lastErr = chromeApi.runtime?.lastError?.message;
          if (lastErr || !resp?.ok) {
            setHandshake('not_installed');
            setStatusDetail(
              lastErr || 'Session sync rejected by extension. Check externally_connectable.'
            );
            return;
          }
          setHandshake('connected_synced');
          setStatusDetail(
            `Connected & Synced! Session + Master Profile pushed cleanly to chrome.storage.local (${new Date().toLocaleTimeString()}). You can now return to your job tab.`
          );
        }
      );
    } catch (err) {
      setSyncing(false);
      setHandshake('not_installed');
      setStatusDetail(err instanceof Error ? err.message : 'Sync failed.');
    }
  }, [extensionId, isValidIdFormat, isConfigured, signInWithGoogle, user]);

  const runPing = useCallback(() => {
    if (!isValidIdFormat) {
      setHandshake('not_installed');
      setStatusDetail(
        'NEXT_PUBLIC_EXTENSION_ID is missing or invalid (expected 32 lowercase letters a-p).'
      );
      return;
    }

    const chromeApi = (window as unknown as { chrome?: ChromeRuntimeLike }).chrome;
    if (!chromeApi?.runtime?.sendMessage) {
      setHandshake('not_installed');
      setStatusDetail(
        'Chrome extension messaging API unavailable. Open this page in Google Chrome after loading the unpacked extension.'
      );
      return;
    }

    setHandshake('checking');
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        setHandshake('not_installed');
        setStatusDetail(
          'Timed out waiting for PONG. Verify the extension is loaded in chrome://extensions and its ID matches NEXT_PUBLIC_EXTENSION_ID.'
        );
      }
    }, 1800);

    try {
      chromeApi.runtime.sendMessage(extensionId, { type: 'PING' }, (resp) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);

        const lastErr = chromeApi.runtime?.lastError?.message;
        if (lastErr || !resp?.pong) {
          setHandshake('not_installed');
          setStatusDetail(
            lastErr
              ? `Not Installed / ID Mismatch (${lastErr})`
              : 'Extension did not reply with PONG. Reload the extension in chrome://extensions.'
          );
          return;
        }

        setExtVersion(typeof resp.version === 'string' ? resp.version : '1.2.3');
        if (!user && isConfigured) {
          setHandshake('installed_signed_out');
          setStatusDetail(
            `Extension v${resp.version ?? '1.2.3'} detected via live PONG. Sign in with Google to sync your session & Master Profile.`
          );
          return;
        }

        if (autoSyncRequested && !autoSyncTriggered.current) {
          autoSyncTriggered.current = true;
          void performSync();
          return;
        }

        if (resp.hasSession && resp.hasProfile) {
          setHandshake('connected_synced');
          setStatusDetail(
            `Connected & Synced with Extension v${resp.version ?? '1.2.3'} (${String(
              resp.userEmail || user?.email || 'active session'
            )}).`
          );
        } else {
          setHandshake('installed_signed_out');
          setStatusDetail(
            `Extension v${resp.version ?? '1.2.3'} detected via live PONG. Click "Sync Session & Profile" below to pair.`
          );
        }
      });
    } catch (err) {
      settled = true;
      clearTimeout(timeout);
      setHandshake('not_installed');
      setStatusDetail(
        err instanceof Error
          ? `Handshake error: ${err.message}`
          : 'Not Installed / ID Mismatch.'
      );
    }
  }, [
    extensionId,
    isValidIdFormat,
    isConfigured,
    user,
    autoSyncRequested,
    performSync,
  ]);

  useEffect(() => {
    if (authLoading) return;
    runPing();
  }, [authLoading, runPing]);

  return (
    <div className="relative z-10 mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge
            variant={
              handshake === 'connected_synced'
                ? 'verified'
                : handshake === 'installed_signed_out'
                  ? 'cyan'
                  : 'trap'
            }
            className="mb-3"
          >
            {handshake === 'connected_synced' ? (
              <>
                <CheckCircle2 className="h-3 w-3" /> Connected &amp; Synced
              </>
            ) : handshake === 'installed_signed_out' ? (
              <>
                <AlertCircle className="h-3 w-3" /> Installed — Sync Required
              </>
            ) : handshake === 'checking' ? (
              <>
                <RefreshCw className="h-3 w-3 animate-spin" /> Pinging Extension...
              </>
            ) : (
              <>
                <XCircle className="h-3 w-3" /> Not Installed / ID Mismatch
              </>
            )}
          </Badge>

          <h1 className="font-heading text-3xl font-bold text-[#F8FAFC]">
            FresherATS 1-Click Co-Pilot
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#94A3B8]">
            One unified dark-glass Chrome Side Panel for Greenhouse, Lever, Ashby,
            SmartRecruiters, Workable, Recruitee, and Workday. Auto-scans skills across
            multi-step portals, builds a 1-page vector ATS PDF, attaches via{' '}
            <span className="font-mono text-[#22D3EE]">DataTransfer</span>, and autofills
            with India defaults in a single click.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {hasChromeStoreUrl ? (
            <Button asChild variant="gradient" size="lg">
              <a
                href={chromeStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="extension-primary-cta"
              >
                <Chrome className="h-4 w-4" />
                Add to Chrome (Web Store)
              </a>
            </Button>
          ) : (
            <Button asChild variant="gradient" size="lg">
              <a
                href="/downloads/fresherats-extension.zip"
                download
                data-testid="extension-primary-cta"
              >
                <Download className="h-4 w-4" />
                Download Extension (.zip)
              </a>
            </Button>
          )}
          <Button
            variant="outline"
            size="lg"
            onClick={handshake === 'not_installed' ? runPing : () => void performSync()}
            disabled={syncing}
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#22D3EE]" />
            ) : (
              <Link2 className="h-4 w-4 text-[#22D3EE]" />
            )}
            {handshake === 'not_installed'
              ? 'Re-check Connection'
              : !user && isConfigured
                ? 'Sign in to Auto-Sync'
                : syncing
                  ? 'Syncing...'
                  : 'Sync Session & Profile'}
          </Button>
        </div>
      </div>

      {/* Live Handshake Diagnostic Banner */}
      <div
        className={`mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs ${
          handshake === 'connected_synced'
            ? 'pill-verified'
            : handshake === 'installed_signed_out'
              ? 'border border-[#22D3EE]/35 bg-[#06B6D4]/15 text-[#67E8F9]'
              : 'pill-trap'
        }`}
      >
        <span>
          <strong>Live Handshake Status:</strong> {statusDetail}
          {extVersion ? ` (v${extVersion})` : ''}
        </span>
        <button
          type="button"
          onClick={runPing}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-current/25 px-2 py-1 font-mono text-[10px] hover:bg-white/10"
        >
          <RefreshCw className="h-3 w-3" /> PING
        </button>
      </div>

      {/* Visual 3-Step Install Guide */}
      <div className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          {
            step: '01',
            icon: <FolderOpen className="h-5 w-5 text-[#A78BFA]" />,
            title: 'Download & Unzip Package',
            desc: 'Click "Download Extension (.zip)" above and extract fresherats-extension.zip to a permanent folder on your computer.',
          },
          {
            step: '02',
            icon: <Chrome className="h-5 w-5 text-[#22D3EE]" />,
            title: 'Open chrome://extensions',
            desc: 'Toggle "Developer mode" ON (top-right), click "Load unpacked", and select the unzipped folder containing manifest.json.',
          },
          {
            step: '03',
            icon: <Puzzle className="h-5 w-5 text-[#34D399]" />,
            title: 'Auto-Sync & 1-Click Apply',
            desc: 'Click "Sync Session & Profile" (or "Connect & Sync Profile" inside the side panel) and hit Start 1-Click Apply Flow on any ATS job.',
          },
        ].map((item) => (
          <div key={item.step} className="glass-card rounded-xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.7)]">
                {item.icon}
              </span>
              <span className="font-mono text-xs text-[#64748B]">STEP {item.step}</span>
            </div>
            <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
              {item.title}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Capabilities + Link to Updated Pricing */}
      <div className="glass-surface grid grid-cols-1 gap-6 rounded-xl p-6 md:grid-cols-2">
        <div className="space-y-3">
          <h3 className="font-heading text-base font-semibold text-[#F8FAFC]">
            Unified 1-Click Side Panel (Zero Tabs)
          </h3>
          <ul className="space-y-2.5 text-xs text-[#94A3B8]">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
              <span>
                <strong className="text-[#F8FAFC]">Auto-Scan &amp; Multi-Step Memory:</strong>{' '}
                Caches Workday &amp; ATS job descriptions across Sign-In gates automatically.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <FileDown className="mt-0.5 h-4 w-4 shrink-0 text-[#22D3EE]" />
              <span>
                <strong className="text-[#F8FAFC]">1-Click Tailor, Attach &amp; Autofill:</strong>{' '}
                Compiles a 1-page vector PDF, attaches via DataTransfer, fills fields, and saves to your Vault.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
              <span>
                <strong className="text-[#F8FAFC]">Grounded Open Questions:</strong> Detects
                custom textareas and drafts + inserts honest 3–4 sentence answers in 1 click.
              </span>
            </li>
          </ul>
        </div>
        <div className="flex flex-col justify-between rounded-xl border border-[rgba(99,102,241,0.3)] bg-[rgba(9,11,20,0.6)] p-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#A78BFA]">
              Placement Season Offer — 50% OFF
            </p>
            <p className="mt-1 font-heading text-xl font-bold text-[#F8FAFC]">
              14-Day Free Trial • Plans from ₹99
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Includes 3 AI Tailored Resumes &amp; 3 Auto-Applies free. Lock in 50% OFF: Starter Pack (₹99), Pro Apply (₹299), or Placement Complete (₹599).
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="mt-4 w-fit">
            <Link href="/pricing">View All Plans →</Link>
          </Button>
        </div>
      </div>

      {/* Unified Saved Autofill & Career Profile Editor */}
      <div className="mt-10" id="autofill-profile">
        <UnifiedProfileEditor
          onSaved={() => {
            if (handshake === 'connected_synced') {
              void performSync();
            }
          }}
        />
      </div>
    </div>
  );
}
