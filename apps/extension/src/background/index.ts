import type { MasterProfile } from '@fresher-ats/shared';

export const PROD_API_BASE = 'https://fresherats-f3ee.vercel.app';
export const EXTENSION_VERSION = '1.2.2';

/**
 * Permanently normalizes any API base URL:
 * - Any `*.vercel.app` host (including temporary preview deployments like
 *   `fresherats-f3ee-*-dhiraj128s-projects.vercel.app`) ALWAYS normalizes to
 *   the canonical production origin `https://fresherats-f3ee.vercel.app`.
 * - Allows `http://localhost:3000` for local development.
 * - Allows non-vercel HTTPS custom production domains.
 */
export function normalizeApiBaseUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
    return PROD_API_BASE;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.endsWith('.vercel.app')) {
      return PROD_API_BASE;
    }
    if ((host === 'localhost' || host === '127.0.0.1') && parsed.port === '3000') {
      return `http://${host}:3000`;
    }
    if (parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fall through to canonical prod URL
  }
  return PROD_API_BASE;
}

export interface StoredAuthSession {
  apiBaseUrl: string;
  accessToken: string | null;
  userId: string;
  userEmail: string;
  masterProfile: MasterProfile | null;
  syncedAt: string;
}

export interface CachedJobEntry {
  atsType: string;
  company: string;
  roleTitle: string;
  jdText: string;
  skills: string[];
  url: string;
  cachedAt: string;
}

// Open Chrome Side Panel when clicking the extension toolbar icon
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {});
  }
});

// Handle live handshake & session+profile sync from /extension (externally_connectable)
chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  const type = message?.type;

  if (type === 'PING' || type === 'FRESHER_ATS_PING') {
    chrome.storage.local.get(['fresherAtsAuth'], (data) => {
      const auth = data.fresherAtsAuth as StoredAuthSession | undefined;
      const healedBase = normalizeApiBaseUrl(auth?.apiBaseUrl);
      if (auth && auth.apiBaseUrl !== healedBase) {
        chrome.storage.local.set({
          fresherAtsAuth: { ...auth, apiBaseUrl: healedBase },
        });
      }
      sendResponse({
        ok: true,
        pong: true,
        version: EXTENSION_VERSION,
        hasSession: Boolean(auth?.accessToken || auth?.userEmail),
        hasProfile: Boolean(
          auth?.masterProfile && auth.masterProfile.basics?.fullName?.trim()
        ),
        userEmail: auth?.userEmail ?? null,
        apiBaseUrl: healedBase,
        syncedAt: auth?.syncedAt ?? null,
      });
    });
    return true;
  }

  if (type === 'SYNC_SESSION' || type === 'FRESHER_ATS_AUTH_SYNC') {
    const payload = message.session ?? message.payload ?? {};
    const apiBaseUrl = normalizeApiBaseUrl(
      typeof payload.apiBaseUrl === 'string' ? payload.apiBaseUrl : null
    );

    chrome.storage.local.get(['fresherAtsAuth'], (existing) => {
      const prev = existing.fresherAtsAuth as StoredAuthSession | undefined;
      const incomingProfile = (payload.masterProfile ?? prev?.masterProfile ?? null) as
        | MasterProfile
        | null;
      const session: StoredAuthSession = {
        apiBaseUrl,
        accessToken: payload.accessToken ?? prev?.accessToken ?? null,
        userId: String(payload.userId ?? prev?.userId ?? ''),
        userEmail: String(payload.userEmail ?? payload.email ?? prev?.userEmail ?? ''),
        masterProfile: incomingProfile,
        syncedAt: new Date().toISOString(),
      };

      chrome.storage.local.set({ fresherAtsAuth: session }, async () => {
        // If web page didn't include masterProfile, opportunistically pull it now
        if (!session.masterProfile && session.accessToken) {
          try {
            const res = await fetch(`${session.apiBaseUrl}/api/profile`, {
              headers: {
                Authorization: `Bearer ${session.accessToken}`,
                Accept: 'application/json',
              },
            });
            if (res.ok) {
              const json = await res.json();
              if (json?.profile) {
                session.masterProfile = json.profile as MasterProfile;
                await chrome.storage.local.set({ fresherAtsAuth: session });
              }
            }
          } catch {
            // Non-fatal; side panel will retry on open
          }
        }
        sendResponse({
          ok: true,
          synced: true,
          apiBaseUrl: session.apiBaseUrl,
          syncedAt: session.syncedAt,
          hasToken: Boolean(session.accessToken),
          hasProfile: Boolean(session.masterProfile),
        });
      });
    });
    return true;
  }

  return false;
});

// Internal messages from Content Scripts & Side Panel
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'CACHE_JOB_FOR_HOST') {
    const { hostname, job } = message as {
      hostname: string;
      job: CachedJobEntry;
    };
    if (!hostname || !job?.jdText) {
      sendResponse({ ok: false });
      return false;
    }
    chrome.storage.local.get(['cachedJobsByHost'], (data) => {
      const map = (data.cachedJobsByHost as Record<string, CachedJobEntry>) || {};
      map[hostname.toLowerCase()] = {
        ...job,
        cachedAt: new Date().toISOString(),
      };
      chrome.storage.local.set({ cachedJobsByHost: map }, () => {
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  if (message?.type === 'GET_CACHED_JOB_FOR_HOST') {
    const hostname = String(message.hostname || '').toLowerCase();
    chrome.storage.local.get(['cachedJobsByHost'], (data) => {
      const map = (data.cachedJobsByHost as Record<string, CachedJobEntry>) || {};
      sendResponse({ ok: true, job: map[hostname] ?? null });
    });
    return true;
  }

  if (message?.type === 'API_PROXY') {
    const { path, method = 'GET', body } = message as {
      path: string;
      method?: string;
      body?: unknown;
    };

    chrome.storage.local.get(['fresherAtsAuth'], async (data) => {
      const auth = data.fresherAtsAuth as StoredAuthSession | undefined;
      const baseUrl = normalizeApiBaseUrl(auth?.apiBaseUrl);

      // Self-heal stale preview URLs inside chrome.storage.local immediately
      if (auth && auth.apiBaseUrl !== baseUrl) {
        chrome.storage.local.set({
          fresherAtsAuth: { ...auth, apiBaseUrl: baseUrl },
        });
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (auth?.accessToken) {
        headers.Authorization = `Bearer ${auth.accessToken}`;
      }

      try {
        const res = await fetch(`${baseUrl}${path}`, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
        });
        let json: Record<string, unknown> = {};
        try {
          json = (await res.json()) as Record<string, unknown>;
        } catch {
          json = {};
        }

        // Keep cached masterProfile fresh when /api/profile succeeds
        if (res.ok && path === '/api/profile' && json.profile && auth) {
          const updated: StoredAuthSession = {
            ...auth,
            apiBaseUrl: baseUrl,
            masterProfile: json.profile as MasterProfile,
            syncedAt: new Date().toISOString(),
          };
          chrome.storage.local.set({ fresherAtsAuth: updated });
        }

        sendResponse({ ok: res.ok, status: res.status, data: json, baseUrl });
      } catch (err) {
        sendResponse({
          ok: false,
          status: 0,
          baseUrl,
          error:
            err instanceof Error
              ? `${err.message} (${baseUrl})`
              : `Network error reaching ${baseUrl}`,
        });
      }
    });
    return true;
  }

  return false;
});
