import type { ExternalPlayerChoice } from './preferences';

export interface DownloadDirInfo {
  uri: string;
  name: string;
}

export interface DirectDownloadResult {
  ok: boolean;
  fileName?: string;
  location?: string;
  uri?: string;
  mime?: string;
  sizeBytes?: number;
  error?: string;
}

interface DownloadNativeBridge {
  getDownloadDirInfo?: () => string;
  pickDownloadDir?: (callbackId: string) => void;
  clearDownloadDir?: () => boolean;
  getInstalledLinkApps?: () => string;
  sendUrlToApp?: (
    rawUrl: string,
    title: string,
    targetPackage: string,
    targetActivity: string
  ) => boolean;
  downloadDirectMedia?: (
    rawUrl: string,
    suggestedName: string,
    mimeHint: string,
    callbackId: string
  ) => void;
}

type DownloadWindow = Window & {
  ShareLinkNative?: DownloadNativeBridge;
  __SHARELINK_DOWNLOAD_CBS__?: Record<string, (jsonText: string) => void>;
  __resolveShareLinkDownload?: (callbackId: string, jsonText: string) => void;
};

function ensureDownloadDispatcher(): DownloadWindow {
  const win = window as DownloadWindow;
  if (!win.__SHARELINK_DOWNLOAD_CBS__) {
    win.__SHARELINK_DOWNLOAD_CBS__ = {};
  }
  if (!win.__resolveShareLinkDownload) {
    win.__resolveShareLinkDownload = (callbackId: string, jsonText: string) => {
      const cb = win.__SHARELINK_DOWNLOAD_CBS__?.[callbackId];
      if (cb) {
        delete win.__SHARELINK_DOWNLOAD_CBS__![callbackId];
        cb(jsonText);
      }
    };
  }
  return win;
}

export function isNativeDownloadSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as DownloadWindow).ShareLinkNative;
  return typeof bridge?.downloadDirectMedia === 'function';
}

export function isNativeDownloadDirSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as DownloadWindow).ShareLinkNative;
  return typeof bridge?.pickDownloadDir === 'function';
}

export function isNativeLinkAppsSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as DownloadWindow).ShareLinkNative;
  return (
    typeof bridge?.getInstalledLinkApps === 'function' &&
    typeof bridge?.sendUrlToApp === 'function'
  );
}

export function getSavedDownloadDir(): DownloadDirInfo | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as DownloadWindow).ShareLinkNative;
  if (typeof bridge?.getDownloadDirInfo !== 'function') return null;
  try {
    const raw = bridge.getDownloadDirInfo();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DownloadDirInfo>;
    if (parsed && typeof parsed.uri === 'string' && parsed.uri.trim()) {
      return {
        uri: parsed.uri.trim(),
        name:
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
            : parsed.uri.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function chooseDownloadDir(): Promise<DownloadDirInfo | null> {
  if (!isNativeDownloadDirSupported()) return Promise.resolve(null);
  const win = ensureDownloadDispatcher();
  const cbId = `dldir_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    win.__SHARELINK_DOWNLOAD_CBS__![cbId] = (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as {
          cancelled?: boolean;
          uri?: string;
          name?: string;
        };
        if (parsed.cancelled || !parsed.uri) {
          resolve(null);
          return;
        }
        resolve({
          uri: parsed.uri,
          name: parsed.name || parsed.uri,
        });
      } catch {
        resolve(null);
      }
    };
    try {
      win.ShareLinkNative?.pickDownloadDir?.(cbId);
    } catch {
      delete win.__SHARELINK_DOWNLOAD_CBS__![cbId];
      resolve(null);
    }
  });
}

export function clearSavedDownloadDir(): void {
  if (typeof window === 'undefined') return;
  try {
    (window as DownloadWindow).ShareLinkNative?.clearDownloadDir?.();
  } catch {
    // Ignore bridge error
  }
}

export function getInstalledLinkApps(): ExternalPlayerChoice[] {
  if (typeof window === 'undefined') return [];
  const bridge = (window as DownloadWindow).ShareLinkNative;
  if (typeof bridge?.getInstalledLinkApps !== 'function') return [];
  try {
    const raw = bridge.getInstalledLinkApps();
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ExternalPlayerChoice =>
        Boolean(item) &&
        typeof item.packageName === 'string' &&
        typeof item.label === 'string'
    );
  } catch {
    return [];
  }
}

export function sendUrlToExternalApp(
  url: string,
  title: string,
  target: ExternalPlayerChoice | null
): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as DownloadWindow).ShareLinkNative;
  if (typeof bridge?.sendUrlToApp === 'function') {
    return Boolean(
      bridge.sendUrlToApp(
        url,
        title || '',
        target?.packageName || '',
        target?.activityName || ''
      )
    );
  }
  try {
    if (navigator.share) {
      void navigator.share({ title: title || undefined, url }).catch(() => {});
      return true;
    }
  } catch {
    // Fallback below
  }
  return false;
}

export function downloadDirectMediaFile(
  url: string,
  suggestedName: string,
  mimeHint: string,
  onProgress?: (percent: number) => void
): Promise<DirectDownloadResult> {
  if (isNativeDownloadSupported()) {
    const win = ensureDownloadDispatcher();
    const cbId = `dlmedia_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const progressHandler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id?: string; percent?: number }>).detail;
      if (detail?.id === cbId && typeof detail.percent === 'number') {
        onProgress?.(detail.percent);
      }
    };
    window.addEventListener('sharelink-download-progress', progressHandler);
    return new Promise((resolve) => {
      win.__SHARELINK_DOWNLOAD_CBS__![cbId] = (jsonText: string) => {
        window.removeEventListener('sharelink-download-progress', progressHandler);
        try {
          const parsed = JSON.parse(jsonText) as DirectDownloadResult;
          resolve(parsed);
        } catch {
          resolve({ ok: false, error: 'parse_error' });
        }
      };
      try {
        win.ShareLinkNative?.downloadDirectMedia?.(
          url,
          suggestedName || '',
          mimeHint || '',
          cbId
        );
      } catch {
        window.removeEventListener('sharelink-download-progress', progressHandler);
        delete win.__SHARELINK_DOWNLOAD_CBS__![cbId];
        resolve({ ok: false, error: 'bridge_error' });
      }
    });
  }

  // Browser fallback: trigger download anchor
  try {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (suggestedName) {
      a.download = suggestedName.replace(/[\\/:*?"<>|]+/g, '_').trim();
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return Promise.resolve({
      ok: true,
      fileName: suggestedName || url,
      location: 'Downloads',
    });
  } catch {
    return Promise.resolve({ ok: false, error: 'web_download_failed' });
  }
}
