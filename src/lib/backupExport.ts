export interface BackupDirInfo {
  uri: string;
  name: string;
}

export interface BackupSaveResult {
  status: 'saved' | 'cancelled' | 'error';
  fileName?: string;
  location?: string;
  error?: string;
}

interface BackupNativeBridge {
  getBackupDirInfo?: () => string;
  pickBackupDir?: (callbackId: string) => void;
  clearBackupDir?: () => boolean;
  saveBackupJson?: (
    fileName: string,
    jsonContent: string,
    forceSaveAs: boolean,
    callbackId: string
  ) => void;
}

type BackupWindow = Window & {
  ShareLinkNative?: BackupNativeBridge;
  __SHARELINK_BACKUP_CBS__?: Record<string, (jsonText: string) => void>;
  __resolveShareLinkBackup?: (callbackId: string, jsonText: string) => void;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<{
    name?: string;
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
};

function ensureBackupDispatcher(): BackupWindow {
  const win = window as BackupWindow;
  if (!win.__SHARELINK_BACKUP_CBS__) {
    win.__SHARELINK_BACKUP_CBS__ = {};
  }
  if (!win.__resolveShareLinkBackup) {
    win.__resolveShareLinkBackup = (callbackId: string, jsonText: string) => {
      const cb = win.__SHARELINK_BACKUP_CBS__?.[callbackId];
      if (cb) {
        delete win.__SHARELINK_BACKUP_CBS__![callbackId];
        cb(jsonText);
      }
    };
  }
  return win;
}

export function isNativeBackupLocationSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as BackupWindow).ShareLinkNative;
  return (
    typeof bridge?.pickBackupDir === 'function' &&
    typeof bridge?.saveBackupJson === 'function'
  );
}

export function isWebSaveFilePickerSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as BackupWindow).showSaveFilePicker === 'function';
}

export function getSavedBackupDir(): BackupDirInfo | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as BackupWindow).ShareLinkNative;
  if (typeof bridge?.getBackupDirInfo !== 'function') return null;
  try {
    const raw = bridge.getBackupDirInfo();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BackupDirInfo>;
    if (parsed && typeof parsed.uri === 'string' && parsed.uri.trim()) {
      return {
        uri: parsed.uri.trim(),
        name: typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim()
          : parsed.uri.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function chooseBackupDir(): Promise<BackupDirInfo | null> {
  if (!isNativeBackupLocationSupported()) return Promise.resolve(null);
  const win = ensureBackupDispatcher();
  const cbId = `bkpdir_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    win.__SHARELINK_BACKUP_CBS__![cbId] = (jsonText: string) => {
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
      win.ShareLinkNative?.pickBackupDir?.(cbId);
    } catch {
      delete win.__SHARELINK_BACKUP_CBS__![cbId];
      resolve(null);
    }
  });
}

export function clearSavedBackupDir(): void {
  if (typeof window === 'undefined') return;
  try {
    (window as BackupWindow).ShareLinkNative?.clearBackupDir?.();
  } catch {
    // Ignore bridge error
  }
}

export async function exportBackupJsonFile(
  fileName: string,
  jsonContent: string,
  options?: { forceSaveAs?: boolean }
): Promise<BackupSaveResult> {
  const safeFileName = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  const forceSaveAs = Boolean(options?.forceSaveAs);

  // 1) Android APK native SAF export (remembered folder or ACTION_CREATE_DOCUMENT)
  if (typeof window !== 'undefined' && typeof (window as BackupWindow).ShareLinkNative?.saveBackupJson === 'function') {
    const win = ensureBackupDispatcher();
    const cbId = `bkpsave_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      win.__SHARELINK_BACKUP_CBS__![cbId] = (jsonText: string) => {
        try {
          const parsed = JSON.parse(jsonText) as {
            ok?: boolean;
            cancelled?: boolean;
            fileName?: string;
            location?: string;
            error?: string;
          };
          if (parsed.cancelled) {
            resolve({ status: 'cancelled' });
          } else if (parsed.ok) {
            resolve({
              status: 'saved',
              fileName: parsed.fileName || safeFileName,
              location: parsed.location || undefined,
            });
          } else {
            resolve({ status: 'error', error: parsed.error || 'write_failed' });
          }
        } catch {
          resolve({ status: 'error', error: 'invalid_response' });
        }
      };
      try {
        win.ShareLinkNative?.saveBackupJson?.(safeFileName, jsonContent, forceSaveAs, cbId);
      } catch {
        delete win.__SHARELINK_BACKUP_CBS__![cbId];
        resolve({ status: 'error', error: 'bridge_error' });
      }
    });
  }

  // 2) Desktop / Chromium File System Access API ("Save As" location picker)
  const picker = (window as BackupWindow).showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker({
        suggestedName: safeFileName,
        types: [
          {
            description: 'JSON Backup',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(jsonContent);
      await writable.close();
      return {
        status: 'saved',
        fileName: handle.name || safeFileName,
      };
    } catch (err) {
      if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
        return { status: 'cancelled' };
      }
      // Fall through to standard browser download if picker is blocked (e.g. iframe policy)
    }
  }

  // 3) Standard browser blob download fallback
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFileName;
  a.click();
  URL.revokeObjectURL(url);
  return { status: 'saved', fileName: safeFileName };
}

const LAST_BACKUP_KEY = 'sharelink_last_backup_at';
const BACKUP_SNOOZE_KEY = 'sharelink_backup_remind_snooze_until';
const DAY_MS = 24 * 60 * 60 * 1000;

export function getLastBackupAt(): number | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_KEY);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function recordBackupCompleted(ts = Date.now()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(ts));
    localStorage.removeItem(BACKUP_SNOOZE_KEY);
  } catch {
    // Ignore storage error
  }
}

export function snoozeBackupReminder(days = 7): void {
  try {
    localStorage.setItem(BACKUP_SNOOZE_KEY, String(Date.now() + days * DAY_MS));
  } catch {
    // Ignore storage error
  }
}

export function getDaysSinceBackup(now = Date.now()): number | null {
  const last = getLastBackupAt();
  if (!last) return null;
  return Math.max(0, Math.floor((now - last) / DAY_MS));
}

export function isBackupReminderDue(linksCount: number, thresholdDays = 7): boolean {
  if (linksCount < 3) return false;
  try {
    const snoozeRaw = localStorage.getItem(BACKUP_SNOOZE_KEY);
    if (snoozeRaw) {
      const until = Number(snoozeRaw);
      if (Number.isFinite(until) && Date.now() < until) {
        return false;
      }
    }
  } catch {
    // Ignore storage error
  }
  const days = getDaysSinceBackup();
  return days === null || days >= thresholdDays;
}
