'use client';

import React, { useCallback, useEffect, useState } from 'react';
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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/AuthProvider';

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

export default function ExtensionConnectPage() {
  const { user, signInWithGoogle, isConfigured } = useAuth();
  const [handshake, setHandshake] = useState<HandshakeState>('checking');
  const [statusDetail, setStatusDetail] = useState<string>(
    'Checking live handshake with the FresherATS Chrome Extension...'
  );
  const [extVersion, setExtVersion] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const extensionId = (process.env.NEXT_PUBLIC_EXTENSION_ID ?? '').trim();
  const isValidIdFormat = /^[a-p]{32}$/.test(extensionId);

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

        setExtVersion(typeof resp.version === 'string' ? resp.version : '1.1.0');
        if (!user && isConfigured) {
          setHandshake('installed_signed_out');
          setStatusDetail(
            `Extension v${resp.version ?? '1.1.0'} detected via live PONG. Sign in with Google to sync your session.`
          );
        } else if (resp.hasSession) {
          setHandshake('connected_synced');
          setStatusDetail(
            `Connected & Synced with Extension v${resp.version ?? '1.1.0'} (${String(
              resp.userEmail || user?.email || 'active session'
            )}).`
          );
        } else {
          setHandshake('installed_signed_out');
          setStatusDetail(
            `Extension v${resp.version ?? '1.1.0'} detected via live PONG. Click "Sync Session to Extension" below to pair.`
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
  }, [extensionId, isValidIdFormat, isConfigured, user]);

  useEffect(() => {
    runPing();
  }, [runPing]);

  const handleSyncSession = () => {
    if (!user && isConfigured) {
      void signInWithGoogle();
      return;
    }

    const chromeApi = (window as unknown as { chrome?: ChromeRuntimeLike }).chrome;
    if (!isValidIdFormat || !chromeApi?.runtime?.sendMessage) {
      runPing();
      return;
    }

    setSyncing(true);
    chromeApi.runtime.sendMessage(
      extensionId,
      {
        type: 'SYNC_SESSION',
        session: {
          accessToken: user?.accessToken ?? null,
          userId: user?.id ?? '',
          email: user?.email ?? '',
          apiBaseUrl: window.location.origin,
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
          `Connected & Synced! Session pushed securely to chrome.storage.local (${new Date().toLocaleTimeString()}).`
        );
      }
    );
  };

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
                <AlertCircle className="h-3 w-3" /> Installed — Sign in required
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
            FresherATS Chrome Side Panel
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#94A3B8]">
            A docked dark-glass assistant on Greenhouse, Lever, Ashby, SmartRecruiters,
            Workable, Recruitee, and Workday job pages. Scan skills client-side, compile
            1-page vector PDFs, auto-attach via{' '}
            <span className="font-mono text-[#22D3EE]">DataTransfer</span>, and autofill
            with India defaults.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button asChild variant="gradient" size="lg">
            <a href="/downloads/fresherats-extension.zip" download>
              <Download className="h-4 w-4" />
              Download Extension (.zip)
            </a>
          </Button>
          <Button
            variant="outline"
            size="lg"
            onClick={handshake === 'not_installed' ? runPing : handleSyncSession}
            disabled={syncing}
          >
            <Link2 className="h-4 w-4 text-[#22D3EE]" />
            {handshake === 'not_installed'
              ? 'Re-check Connection'
              : !user && isConfigured
                ? 'Sign in to Sync'
                : syncing
                  ? 'Syncing...'
                  : 'Sync Session to Extension'}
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

      {/* Visual 3-Step Install Guide (Unzip -> chrome://extensions -> Load Unpacked) */}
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
            title: 'Pair & Open Side Panel',
            desc: 'Copy your Extension ID (32 letters a–p), click "Re-check Connection", sync your Google session, and launch on any of the 7 ATS boards.',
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
            Built-in Extension Tabs
          </h3>
          <ul className="space-y-2.5 text-xs text-[#94A3B8]">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
              <span>
                <strong className="text-[#F8FAFC]">Scan &amp; Match:</strong> Free client-side
                keyword matching straight from the active DOM JD.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <FileDown className="mt-0.5 h-4 w-4 shrink-0 text-[#22D3EE]" />
              <span>
                <strong className="text-[#F8FAFC]">ATS PDF:</strong> Shared{' '}
                <code className="font-mono text-[#A78BFA]">AtsResumePdf</code> compiles a
                selectable PDF Blob and attaches via DataTransfer API.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
              <span>
                <strong className="text-[#F8FAFC]">Autofill &amp; Q&amp;A:</strong> Adapters
                for all 7 ATS platforms plus 1-click Download Tailored PDF fallback.
              </span>
            </li>
          </ul>
        </div>
        <div className="flex flex-col justify-between rounded-xl border border-[rgba(99,102,241,0.3)] bg-[rgba(9,11,20,0.6)] p-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#A78BFA]">
              Simple Student Pricing
            </p>
            <p className="mt-1 font-heading text-xl font-bold text-[#F8FAFC]">
              Free Starter • Apply Pass ₹149/mo
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Unlimited job board + 3 lifetime free AI tailored resumes. Placement Season Pass at ₹399 (3 months, no auto-debit).
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="mt-4 w-fit">
            <Link href="/pricing">View All Plans →</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
