export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.2.9';

export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '1.2.9-dev';

const VERSION_STORAGE_KEY = 'ego_ole_app_version_v2';

let registeredUpdateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;
let updateCheckInFlight: Promise<{ updateAvailable: boolean; version: string }> | null = null;
let pendingUpdateInfo: { version: string } | null = null;

export function registerUpdateSW(fn: (reloadPage?: boolean) => Promise<void>): void {
  registeredUpdateSW = fn;
}

export function getPendingAppUpdate(): { version: string } | null {
  return pendingUpdateInfo;
}

export function notifyAppUpdateAvailable(version?: string): void {
  const cleanVersion = (version || '').trim() || APP_VERSION;
  pendingUpdateInfo = { version: cleanVersion };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('sw-need-refresh', {
        detail: { version: cleanVersion },
      })
    );
  }
}

export async function clearAllAppCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(keys.map((key) => window.caches.delete(key)));
  } catch {
    // Non-fatal in restricted storage contexts
  }
}

export function markCurrentVersionActive(): void {
  try {
    localStorage.setItem(VERSION_STORAGE_KEY, `${APP_VERSION}:${APP_BUILD_ID}`);
  } catch {
    // ignore
  }
}

export async function checkForAppUpdate(options?: {
  dispatchToast?: boolean;
}): Promise<{ updateAvailable: boolean; version: string }> {
  if (typeof window === 'undefined') {
    return { updateAvailable: false, version: APP_VERSION };
  }

  if (updateCheckInFlight) {
    return updateCheckInFlight;
  }

  updateCheckInFlight = (async () => {
    let swWaiting = false;
    let remoteVersion = APP_VERSION;
    let remoteBuildMismatch = false;

    if ('serviceWorker' in navigator && import.meta.env.PROD && navigator.onLine) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (reg) => {
            const scriptUrl =
              reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
            if (!scriptUrl.endsWith('/sw.js')) return;
            try {
              await reg.update();
            } catch {
              // ignore update check failure offline
            }
            if (reg.waiting) {
              swWaiting = true;
            }
          })
        );
      } catch {
        // Non-fatal
      }
    }

    if (navigator.onLine) {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
          },
        });
        if (res.ok) {
          const data = (await res.json()) as { version?: string; buildId?: string };
          if (data?.version && typeof data.version === 'string') {
            remoteVersion = data.version.trim();
            if (remoteVersion && remoteVersion !== APP_VERSION) {
              remoteBuildMismatch = true;
            }
          }
          if (
            data?.buildId &&
            typeof data.buildId === 'string' &&
            data.buildId.trim() !== APP_BUILD_ID
          ) {
            remoteBuildMismatch = true;
          }
        }
      } catch {
        // Offline or network transient error
      }
    }

    const updateAvailable = swWaiting || remoteBuildMismatch;
    if (updateAvailable && options?.dispatchToast !== false) {
      notifyAppUpdateAvailable(remoteVersion);
    }

    return { updateAvailable, version: remoteVersion };
  })();

  try {
    return await updateCheckInFlight;
  } finally {
    updateCheckInFlight = null;
  }
}

export async function applyAppUpdateNow(): Promise<void> {
  pendingUpdateInfo = null;
  await clearAllAppCaches();

  if ('serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      regs.forEach((reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      });
    } catch {
      // ignore
    }
  }

  if (registeredUpdateSW) {
    try {
      const reloadFallback = window.setTimeout(() => {
        window.location.reload();
      }, 1000);
      await registeredUpdateSW(true);
      window.setTimeout(() => {
        window.clearTimeout(reloadFallback);
        window.location.reload();
      }, 350);
      return;
    } catch {
      // Fallback to direct reload below
    }
  }

  window.location.reload();
}
