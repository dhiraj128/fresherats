const DEFAULT_API_BASE = 'http://localhost:3000';

export interface StoredAuthSession {
  accessToken: string | null;
  userId: string;
  email: string;
  apiBaseUrl: string;
  syncedAt: string;
}

// Open Chrome Side Panel when clicking the extension toolbar icon
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {});
  }
});

// Listen for live handshake & session sync from /extension (externally_connectable)
chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  const type = message?.type;

  if (type === 'PING' || type === 'FRESHER_ATS_PING') {
    chrome.storage.local.get(['fresherAtsAuth'], (data) => {
      const auth = data.fresherAtsAuth as StoredAuthSession | undefined;
      sendResponse({
        ok: true,
        pong: true,
        version: '1.1.0',
        hasSession: Boolean(auth?.accessToken),
        userEmail: auth?.email ?? null,
        syncedAt: auth?.syncedAt ?? null,
      });
    });
    return true;
  }

  if (type === 'SYNC_SESSION' || type === 'FRESHER_ATS_AUTH_SYNC') {
    const payload = message.session ?? message.payload ?? {};
    const session: StoredAuthSession = {
      accessToken: payload.accessToken ?? null,
      userId: payload.userId ?? '',
      email: payload.email ?? '',
      apiBaseUrl: payload.apiBaseUrl ?? DEFAULT_API_BASE,
      syncedAt: new Date().toISOString(),
    };
    chrome.storage.local.set({ fresherAtsAuth: session }, () => {
      sendResponse({
        ok: true,
        synced: true,
        syncedAt: session.syncedAt,
        hasToken: Boolean(session.accessToken),
      });
    });
    return true;
  }

  return false;
});

// Internal API proxy for the Side Panel (avoids cross-origin cookie/header issues)
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'API_PROXY') {
    const { path, method = 'GET', body } = message as {
      path: string;
      method?: string;
      body?: unknown;
    };

    chrome.storage.local.get(['fresherAtsAuth'], async (data) => {
      const auth = data.fresherAtsAuth as StoredAuthSession | undefined;
      const baseUrl = auth?.apiBaseUrl || DEFAULT_API_BASE;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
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
        const json = await res.json();
        sendResponse({ ok: res.ok, status: res.status, data: json });
      } catch (err) {
        sendResponse({
          ok: false,
          status: 0,
          error: err instanceof Error ? err.message : 'API unreachable',
        });
      }
    });
    return true;
  }
  return false;
});
