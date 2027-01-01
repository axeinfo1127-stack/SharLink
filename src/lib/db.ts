import type { BackupPayload, Folder, LinkItem } from '../types';
import {
  compressImageElementToThumb,
  extractImageTitleFromUrl,
  isDirectImageUrl,
  isLocalImageUrl,
  isPhonePath,
} from './imageThumb';

const DB_NAME = 'RawabitiDB';
const DB_VERSION = 2;

export const COLOR_PALETTE = [
  '#3b82f6',
  '#f97316',
  '#eab308',
  '#a855f7',
  '#10b981',
  '#06b6d4',
  '#ef4444',
  '#64748b',
];

export const EMOJI_PRESETS = [
  '📁',
  '🔖',
  '🇪🇸',
  '🌐',
  '⚡',
  '🇬🇧',
  '💻',
  '📚',
  '🎨',
  '🎬',
  '🛠️',
  '📌',
];

export const INITIAL_FOLDERS: Folder[] = [
  { id: 'esp', name: 'Espagnol Corso védio', icon: '🇪🇸', color: '#f97316' },
  { id: 'net', name: 'cablage net', icon: '🌐', color: '#06b6d4' },
  { id: 'espan', name: 'espan', icon: '📘', color: '#3b82f6' },
  { id: 'placo', name: 'placoplâtre', icon: '🧱', color: '#64748b' },
  { id: 'temp', name: 'temp', icon: '📌', color: '#ef4444' },
  { id: 'elec', name: 'electric important cours', icon: '⚡', color: '#eab308' },
  { id: 'ang', name: 'anglais cours', icon: '🇬🇧', color: '#a855f7' },
  { id: 'sedoure', name: 'sedoure', icon: '🛠️', color: '#10b981' },
  { id: 'france', name: 'France', icon: '🇫🇷', color: '#3b82f6' },
  { id: 'gen', name: 'عام', icon: '🔖', color: '#64748b' },
];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('links')) {
          db.createObjectStore('links', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('localMedia')) {
          db.createObjectStore('localMedia', { keyPath: 'id' });
        }
      };
      req.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = (event) => {
        dbPromise = null;
        reject((event.target as IDBOpenDBRequest).error || new Error('IndexedDB open failed'));
      };
      req.onblocked = () => {
        dbPromise = null;
        reject(new Error('IndexedDB open blocked'));
      };
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });
  return dbPromise;
}

async function getAllFromStore<T>(storeName: 'folders' | 'links'): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
    tx.onabort = () => reject(tx.error || new Error('Read aborted'));
  });
}

export async function putFolder(folder: Folder): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('folders', 'readwrite');
    tx.objectStore('folders').put(folder);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Write aborted'));
  });
}

export async function deleteFolderFromDB(folderId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('folders', 'readwrite');
    tx.objectStore('folders').delete(folderId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Delete aborted'));
  });
}

export async function putLink(link: LinkItem): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('links', 'readwrite');
    tx.objectStore('links').put(link);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Write aborted'));
  });
}

export async function deleteLinkFromDB(linkId: string): Promise<void> {
  if (!linkId) {
    throw new Error('معرّف الرابط غير صالح');
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction('links', 'readwrite');
      const store = tx.objectStore('links');
      const req = store.delete(linkId);
      req.onerror = () => reject(req.error || new Error('Delete request failed'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Delete transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Delete transaction aborted'));
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });
}

export interface LocalMediaRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  size: number;
  mediaType: 'video' | 'audio';
  ts: number;
}

export function isLocalMediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim().toLowerCase();
  return (
    trimmed.startsWith('local-media://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('android-local://')
  );
}

export function isAndroidContentUri(rawUrl: string): boolean {
  const trimmed = rawUrl.trim().toLowerCase();
  return trimmed.startsWith('content://') || trimmed.startsWith('android-local://');
}

export function getLocalMediaIdFromUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed.toLowerCase().startsWith('local-media://')) return null;
  const id = trimmed.slice('local-media://'.length).trim();
  return id || null;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export async function saveLocalMediaBlob(record: LocalMediaRecord): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('localMedia', 'readwrite');
    tx.objectStore('localMedia').put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save local media'));
    tx.onabort = () => reject(tx.error || new Error('Save local media aborted'));
  });
}

export async function getLocalMediaBlob(id: string): Promise<LocalMediaRecord | null> {
  if (!id) return null;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('localMedia', 'readonly');
    const req = tx.objectStore('localMedia').get(id);
    req.onsuccess = () => resolve((req.result as LocalMediaRecord | undefined) || null);
    req.onerror = () => reject(req.error || new Error('Failed to load local media'));
    tx.onabort = () => reject(tx.error || new Error('Read local media aborted'));
  });
}

export async function deleteLocalMediaBlob(id: string): Promise<void> {
  if (!id) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('localMedia', 'readwrite');
    tx.objectStore('localMedia').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete local media'));
    tx.onabort = () => reject(tx.error || new Error('Delete local media aborted'));
  });
}

export async function listAllLocalMediaBlobs(): Promise<
  Array<{ id: string; fileName: string; size: number; mediaType: 'video' | 'audio'; ts: number }>
> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('localMedia', 'readonly');
      const req = tx.objectStore('localMedia').getAll();
      req.onsuccess = () => {
        const rows = (req.result as LocalMediaRecord[] | undefined) || [];
        resolve(
          rows.map((r) => ({
            id: r.id,
            fileName: r.fileName,
            size: typeof r.size === 'number' ? r.size : r.blob?.size || 0,
            mediaType: r.mediaType,
            ts: r.ts,
          }))
        );
      };
      req.onerror = () => reject(req.error || new Error('Failed to list local media'));
      tx.onabort = () => reject(tx.error || new Error('List local media aborted'));
    });
  } catch {
    return [];
  }
}

export function extractVideoThumbnailFromFile(file: File | Blob): Promise<string> {
  return new Promise((resolve) => {
    let objectUrl = '';
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      resolve('');
      return;
    }
    const video = document.createElement('video');
    let settled = false;
    const finish = (dataUrl: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // Ignore cleanup errors
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      resolve(dataUrl);
    };
    const timer = window.setTimeout(() => finish(''), 4500);
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.onerror = () => finish('');
    video.onloadedmetadata = () => {
      const targetTime = Number.isFinite(video.duration) && video.duration > 1.2 ? 1 : 0.1;
      try {
        video.currentTime = targetTime;
      } catch {
        finish('');
      }
    };
    video.onseeked = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish('');
          return;
        }
        const scale = Math.min(1, 640 / Math.max(vw, vh));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('');
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', 0.78));
      } catch {
        finish('');
      }
    };
    video.src = objectUrl;
  });
}

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'gclsrc',
  'dclid',
  'msclkid',
  'yclid',
  'wbraid',
  'gbraid',
  'twclid',
  'ttclid',
  'igshid',
  'igsh',
  'si',
  'mc_cid',
  'mc_eid',
  'mkt_tok',
  '_hsenc',
  '_hsmi',
  'ref_src',
  'ref_url',
  'spm',
  'feature',
  'share_id',
  'mibextid',
  'rdid',
]);

export function stripTrackingParams(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || isLocalMediaUrl(trimmed) || isLocalImageUrl(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return trimmed;
    }
    let changed = false;
    const keys = Array.from(parsed.searchParams.keys());
    for (const key of keys) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
        parsed.searchParams.delete(key);
        changed = true;
      }
    }
    if (!changed) return trimmed;
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function normalizeUrl(rawUrl: string): string {
  const trimmed = stripTrackingParams(rawUrl);
  if (isLocalMediaUrl(trimmed) || isLocalImageUrl(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const port = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '') || '';
    return `${protocol}//${host}${port}${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

export async function findDuplicateLinkInDB(
  url: string,
  excludeId?: string
): Promise<LinkItem | null> {
  const target = normalizeUrl(url);
  if (!target) return null;
  const allLinks = await getAllFromStore<LinkItem>('links');
  return (
    allLinks.find(
      (item) => !item.deletedAt && item.id !== excludeId && normalizeUrl(item.url) === target
    ) || null
  );
}

export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function loadInitialData(): Promise<{ folders: Folder[]; links: LinkItem[] }> {
  const now = Date.now();
  let folders = await getAllFromStore<Folder>('folders');
  const expiredFolders = folders.filter(
    (f) => typeof f.deletedAt === 'number' && now - f.deletedAt > TRASH_RETENTION_MS
  );
  if (expiredFolders.length > 0) {
    for (const f of expiredFolders) {
      await deleteFolderFromDB(f.id);
    }
    const expiredFolderIds = new Set(expiredFolders.map((f) => f.id));
    folders = folders.filter((f) => !expiredFolderIds.has(f.id));
  }

  const activeFolders = folders.filter((f) => !f.deletedAt);
  if (!activeFolders.length && !folders.length) {
    for (const f of INITIAL_FOLDERS) {
      await putFolder(f);
    }
    folders = [...INITIAL_FOLDERS];
  }

  let links = await getAllFromStore<LinkItem>('links');
  const expiredLinks = links.filter(
    (l) => typeof l.deletedAt === 'number' && now - l.deletedAt > TRASH_RETENTION_MS
  );
  if (expiredLinks.length > 0) {
    for (const l of expiredLinks) {
      if (l.mediaStorage === 'idb' && isLocalMediaUrl(l.url)) {
        const mediaId = getLocalMediaIdFromUrl(l.url);
        if (mediaId) await deleteLocalMediaBlob(mediaId).catch(() => {});
      }
      await deleteLinkFromDB(l.id);
    }
    const expiredLinkIds = new Set(expiredLinks.map((l) => l.id));
    links = links.filter((l) => !expiredLinkIds.has(l.id));
  }

  links.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return { folders, links };
}

export async function importBackupData(payload: BackupPayload): Promise<{
  foldersCount: number;
  linksCount: number;
}> {
  let foldersCount = 0;
  let linksCount = 0;

  if (Array.isArray(payload.folders)) {
    for (const raw of payload.folders) {
      if (raw && typeof raw.id === 'string' && typeof raw.name === 'string') {
        await putFolder({
          id: raw.id,
          name: raw.name.trim(),
          icon: raw.icon || '📁',
          color: raw.color || COLOR_PALETTE[0],
          parentId: typeof raw.parentId === 'string' && raw.parentId ? raw.parentId : null,
          pinned: Boolean(raw.pinned),
          ...(raw.locked ? { locked: true } : {}),
          ...(typeof raw.lockSalt === 'string' && raw.lockSalt
            ? { lockSalt: raw.lockSalt }
            : {}),
          ...(typeof raw.lockHash === 'string' && raw.lockHash
            ? { lockHash: raw.lockHash }
            : {}),
          ...(typeof raw.sourcePlaylistUrl === 'string' && raw.sourcePlaylistUrl
            ? { sourcePlaylistUrl: raw.sourcePlaylistUrl }
            : {}),
          ...(typeof raw.sourcePlaylistId === 'string' && raw.sourcePlaylistId
            ? { sourcePlaylistId: raw.sourcePlaylistId }
            : {}),
          ...(typeof raw.lastPlaylistSyncedAt === 'number'
            ? { lastPlaylistSyncedAt: raw.lastPlaylistSyncedAt }
            : {}),
          ...(typeof raw.deletedAt === 'number' ? { deletedAt: raw.deletedAt } : {}),
        });
        foldersCount += 1;
      }
    }
  }

  if (Array.isArray(payload.links)) {
    for (const raw of payload.links) {
      if (raw && typeof raw.id === 'string' && typeof raw.url === 'string' && typeof raw.title === 'string') {
        await putLink({
          id: raw.id,
          url: raw.url.trim(),
          title: raw.title.trim(),
          folderId: raw.folderId || 'gen',
          note: raw.note ? String(raw.note).trim() : '',
          img: typeof raw.img === 'string' ? raw.img : '',
          ts: typeof raw.ts === 'number' ? raw.ts : Date.now(),
          pinned: Boolean(raw.pinned),
          ...(raw.mediaType === 'video' || raw.mediaType === 'audio'
            ? { mediaType: raw.mediaType }
            : {}),
          ...(typeof raw.mediaMime === 'string' && raw.mediaMime
            ? { mediaMime: raw.mediaMime }
            : {}),
          ...(typeof raw.mediaSize === 'number' && raw.mediaSize > 0
            ? { mediaSize: raw.mediaSize }
            : {}),
          ...(typeof raw.mediaFileName === 'string' && raw.mediaFileName
            ? { mediaFileName: raw.mediaFileName }
            : {}),
          ...(raw.mediaStorage === 'idb' || raw.mediaStorage === 'android'
            ? { mediaStorage: raw.mediaStorage }
            : {}),
          ...(raw.favorite ? { favorite: true } : {}),
          ...(raw.watched ? { watched: true } : {}),
          ...(typeof raw.watchProgressSec === 'number' ? { watchProgressSec: raw.watchProgressSec } : {}),
          ...(typeof raw.watchDurationSec === 'number' ? { watchDurationSec: raw.watchDurationSec } : {}),
          ...(typeof raw.lastPlayedAt === 'number' ? { lastPlayedAt: raw.lastPlayedAt } : {}),
          ...(Array.isArray(raw.tags) && raw.tags.length > 0
            ? {
                tags: Array.from(
                  new Set(raw.tags.map((tg) => String(tg).trim()).filter(Boolean))
                ),
              }
            : {}),
          ...(Array.isArray(raw.timestamps) && raw.timestamps.length > 0
            ? { timestamps: raw.timestamps }
            : {}),
          ...(typeof raw.deletedAt === 'number' ? { deletedAt: raw.deletedAt } : {}),
        });
        linksCount += 1;
      }
    }
  }

  return { foldersCount, linksCount };
}

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result !== 'string') {
        reject(new Error('صيغة الصورة غير صالحة'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('تعذر تحميل الصورة'));
      img.onload = () => {
        const thumb = compressImageElementToThumb(img, 480, 0.72);
        if (!thumb) {
          reject(new Error('تعذر معالجة الصورة'));
          return;
        }
        resolve(thumb);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function compressImageDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      resolve('');
      return;
    }
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      try {
        const thumb = compressImageElementToThumb(img, 480, 0.72);
        resolve(thumb || dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.src = dataUrl;
  });
}

function extractClientYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        ['shorts', 'embed', 'live', 'v'].includes(parts[0]) &&
        /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

interface PreviewResult {
  title: string;
  thumbnailDataUrl: string;
}

export interface NativeLocalMediaPickResult {
  cancelled?: boolean;
  uri?: string;
  fileName?: string;
  mimeType?: string;
  size?: number;
  mediaType?: 'video' | 'audio';
  thumbnailDataUrl?: string;
}

interface ShareLinkNativeBridge {
  fetchPreview?: (url: string, callbackId: string) => void;
  startBackgroundAudio?: (title: string, artist: string, isPlaying: boolean) => void;
  updateBackgroundAudio?: (title: string, artist: string, isPlaying: boolean) => void;
  stopBackgroundAudio?: () => void;
  getInstalledVideoPlayers?: () => string;
  openInExternalPlayer?: (url: string, packageName: string, activityName: string) => boolean;
  openInOriginalApp?: (url: string) => boolean;
  pickLocalMedia?: (kind: 'video' | 'audio', callbackId: string) => void;
  pickLocalMediaMultiple?: (kind: 'video' | 'audio', callbackId: string) => void;
  getLocalMediaPlayUrl?: (uri: string) => string;
  getLocalMediaPlayUrlWithMeta?: (uri: string, fileName: string, sizeBytes: number) => string;
  canUseDeviceAuth?: () => boolean;
  authenticateDevice?: (title: string, subtitle: string, callbackId: string) => void;
  checkLinkStatus?: (callbackId: string, url: string) => void;
  canUseNativePip?: () => boolean;
  setPipVideoActive?: (active: boolean) => void;
  enterPipMode?: () => boolean;
  setVideoRotationMode?: (enabled: boolean) => void;
  setLandscapeFullscreen?: (landscape: boolean) => void;
  requestMediaPermissions?: () => void;
  getScreenBrightness?: () => number;
  setScreenBrightness?: (level: number) => void;
  resetScreenBrightness?: () => void;
  getDeviceVolume?: () => number;
  setDeviceVolume?: (level: number) => void;
  openLocalImage?: (rawUri: string) => boolean;
  shareOut?: (rawUrl: string, title: string, mimeHint: string, imageDataUrl: string) => boolean;
  getInternalStorageInfo?: () => string;
  deleteInternalMediaFile?: (fileName: string) => boolean;
  cleanOrphanMediaFiles?: (referencedNamesJson: string) => string;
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

export async function shareSavedLink(link: LinkItem): Promise<'shared' | 'copied' | 'failed'> {
  const nativeBridge = typeof window !== 'undefined' ? window.ShareLinkNative : undefined;
  if (nativeBridge && typeof nativeBridge.shareOut === 'function') {
    const ok = nativeBridge.shareOut(
      link.url || '',
      link.title || '',
      link.mediaMime || '',
      link.img || ''
    );
    if (ok) return 'shared';
  }
  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  if (canWebShare) {
    try {
      if (isLocalMediaUrl(link.url) || isLocalImageUrl(link.url)) {
        if (link.img && isLocalImageUrl(link.url)) {
          const res = await fetch(link.img);
          const blob = await res.blob();
          const file = new File([blob], `${(link.title || 'image').slice(0, 40)}.jpg`, {
            type: blob.type || 'image/jpeg',
          });
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({ title: link.title, files: [file] });
            return 'shared';
          }
        }
      } else {
        await navigator.share({
          title: link.title || undefined,
          text: link.note || undefined,
          url: link.url,
        });
        return 'shared';
      }
    } catch {
      return 'failed';
    }
  }
  if (!isLocalMediaUrl(link.url) && !isLocalImageUrl(link.url)) {
    try {
      await navigator.clipboard.writeText(link.url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  return 'failed';
}

export interface NativeLocalMediaMultiPickResult {
  cancelled: boolean;
  items?: NativeLocalMediaPickResult[];
}

declare global {
  interface Window {
    ShareLinkNative?: ShareLinkNativeBridge;
    __SHARELINK_PREVIEW_CBS__?: Record<string, (result: PreviewResult) => void>;
    __resolveShareLinkPreview?: (callbackId: string, jsonText: string) => void;
    __SHARELINK_MEDIA_CBS__?: Record<string, (result: NativeLocalMediaPickResult) => void>;
    __resolveShareLinkLocalMedia?: (callbackId: string, jsonText: string) => void;
    __SHARELINK_MULTI_MEDIA_CBS__?: Record<string, (result: NativeLocalMediaMultiPickResult) => void>;
    __resolveShareLinkLocalMediaMulti?: (callbackId: string, jsonText: string) => void;
    __SHARELINK_CHECK_CBS__?: Record<string, (jsonText: string) => void>;
    __resolveShareLinkCheck?: (callbackId: string, jsonText: string) => void;
  }
}

let mediaPickCallbackCounter = 0;

export function pickNativeLocalMedia(
  kind: 'video' | 'audio'
): Promise<NativeLocalMediaPickResult | null> {
  const nativeBridge = window.ShareLinkNative;
  if (!nativeBridge || typeof nativeBridge.pickLocalMedia !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    if (!window.__SHARELINK_MEDIA_CBS__) {
      window.__SHARELINK_MEDIA_CBS__ = {};
    }
    if (!window.__resolveShareLinkLocalMedia) {
      window.__resolveShareLinkLocalMedia = (id: string, jsonText: string) => {
        const cb = window.__SHARELINK_MEDIA_CBS__?.[id];
        if (!cb) return;
        delete window.__SHARELINK_MEDIA_CBS__?.[id];
        try {
          cb(JSON.parse(jsonText) as NativeLocalMediaPickResult);
        } catch {
          cb({ cancelled: true });
        }
      };
    }

    const cbId = `lm_${Date.now()}_${++mediaPickCallbackCounter}`;
    window.__SHARELINK_MEDIA_CBS__[cbId] = (result) => {
      resolve(result);
    };

    try {
      nativeBridge.pickLocalMedia?.(kind, cbId);
    } catch {
      delete window.__SHARELINK_MEDIA_CBS__[cbId];
      resolve(null);
    }
  });
}

export function pickNativeLocalMediaMultiple(
  kind: 'video' | 'audio'
): Promise<NativeLocalMediaMultiPickResult | null> {
  const nativeBridge = window.ShareLinkNative;
  if (!nativeBridge || typeof nativeBridge.pickLocalMediaMultiple !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    if (!window.__SHARELINK_MULTI_MEDIA_CBS__) {
      window.__SHARELINK_MULTI_MEDIA_CBS__ = {};
    }
    if (!window.__resolveShareLinkLocalMediaMulti) {
      window.__resolveShareLinkLocalMediaMulti = (id: string, jsonText: string) => {
        const cb = window.__SHARELINK_MULTI_MEDIA_CBS__?.[id];
        if (!cb) return;
        delete window.__SHARELINK_MULTI_MEDIA_CBS__?.[id];
        try {
          cb(JSON.parse(jsonText) as NativeLocalMediaMultiPickResult);
        } catch {
          cb({ cancelled: true });
        }
      };
    }

    const cbId = `lmm_${Date.now()}_${++mediaPickCallbackCounter}`;
    window.__SHARELINK_MULTI_MEDIA_CBS__[cbId] = (result) => {
      resolve(result);
    };

    try {
      nativeBridge.pickLocalMediaMultiple?.(kind, cbId);
    } catch {
      delete window.__SHARELINK_MULTI_MEDIA_CBS__[cbId];
      resolve(null);
    }
  });
}

let previewCallbackCounter = 0;

function fetchNativeLinkPreview(url: string): Promise<PreviewResult | null> {
  const nativeBridge = window.ShareLinkNative;
  if (!nativeBridge || typeof nativeBridge.fetchPreview !== 'function') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    if (!window.__SHARELINK_PREVIEW_CBS__) {
      window.__SHARELINK_PREVIEW_CBS__ = {};
    }
    if (!window.__resolveShareLinkPreview) {
      window.__resolveShareLinkPreview = (id: string, jsonText: string) => {
        const cb = window.__SHARELINK_PREVIEW_CBS__?.[id];
        if (!cb) return;
        delete window.__SHARELINK_PREVIEW_CBS__?.[id];
        try {
          const parsed = JSON.parse(jsonText) as Partial<PreviewResult>;
          cb({
            title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
            thumbnailDataUrl:
              typeof parsed.thumbnailDataUrl === 'string' ? parsed.thumbnailDataUrl : '',
          });
        } catch {
          cb({ title: '', thumbnailDataUrl: '' });
        }
      };
    }

    const cbId = `pv_${Date.now()}_${++previewCallbackCounter}`;
    const timeoutId = window.setTimeout(() => {
      if (window.__SHARELINK_PREVIEW_CBS__?.[cbId]) {
        delete window.__SHARELINK_PREVIEW_CBS__[cbId];
        resolve(null);
      }
    }, 22000);

    window.__SHARELINK_PREVIEW_CBS__[cbId] = (result) => {
      window.clearTimeout(timeoutId);
      resolve(result);
    };

    try {
      nativeBridge.fetchPreview?.(url, cbId);
    } catch {
      window.clearTimeout(timeoutId);
      delete window.__SHARELINK_PREVIEW_CBS__[cbId];
      resolve(null);
    }
  });
}

export async function fetchLinkPreview(url: string): Promise<PreviewResult> {
  // 1) In standalone Android APK, prefer native Kotlin bridge directly (avoids missing /api route)
  if (typeof window !== 'undefined' && typeof window.ShareLinkNative?.fetchPreview === 'function') {
    const nativeRes = await fetchNativeLinkPreview(url);
    if (nativeRes && (nativeRes.title || nativeRes.thumbnailDataUrl)) {
      return nativeRes;
    }
  } else {
    // 2) Hosted web app: use server-side preview proxy
    try {
      const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          title?: string;
          thumbnailDataUrl?: string;
        };
        const compressedImg = data.thumbnailDataUrl
          ? await compressImageDataUrl(data.thumbnailDataUrl)
          : '';
        if (data.title || compressedImg) {
          return {
            title: typeof data.title === 'string' ? data.title.trim() : '',
            thumbnailDataUrl: compressedImg,
          };
        }
      }
    } catch {
      // Server preview unavailable
    }
  }

  // 3) Client-side YouTube fallback when neither server nor native bridge succeeded
  const ytId = extractClientYouTubeId(url);
  if (ytId) {
    let ytTitle = '';
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${ytId}`
        )}&format=json`
      );
      if (oembedRes.ok) {
        const oembed = (await oembedRes.json()) as { title?: string };
        if (oembed.title) ytTitle = oembed.title.trim();
      }
    } catch {
      // Ignore oEmbed failure
    }
    try {
      const thumbRes = await fetch(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
      if (thumbRes.ok) {
        const blob = await thumbRes.blob();
        const dataUrl = await new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onloadend = () => resolve(typeof r.result === 'string' ? r.result : '');
          r.onerror = () => resolve('');
          r.readAsDataURL(blob);
        });
        const compressed = dataUrl ? await compressImageDataUrl(dataUrl) : '';
        return { title: ytTitle, thumbnailDataUrl: compressed };
      }
    } catch {
      // Ignore thumbnail fetch failure
    }
    return { title: ytTitle, thumbnailDataUrl: '' };
  }

  // 3b) Direct image URL client-side fallback (draws compact 480px thumbnail so full photo isn't stored)
  if (isDirectImageUrl(url) && !isLocalImageUrl(url) && /^https?:\/\//i.test(url.trim())) {
    const guessedTitle = extractImageTitleFromUrl(url);
    try {
      const res = await fetch(url);
      if (res.ok && (res.headers.get('content-type') || '').toLowerCase().startsWith('image/')) {
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onloadend = () => resolve(typeof r.result === 'string' ? r.result : '');
          r.onerror = () => resolve('');
          r.readAsDataURL(blob);
        });
        const compressed = dataUrl ? await compressImageDataUrl(dataUrl) : '';
        if (compressed) {
          return { title: guessedTitle, thumbnailDataUrl: compressed };
        }
      }
    } catch {
      // Fall through to CORS-enabled Image element attempt
    }
    const imgThumb = await new Promise<string>((resolve) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.referrerPolicy = 'no-referrer';
      const timer = window.setTimeout(() => resolve(''), 5000);
      el.onload = () => {
        window.clearTimeout(timer);
        try {
          resolve(compressImageElementToThumb(el, 480, 0.72));
        } catch {
          resolve('');
        }
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        resolve('');
      };
      el.src = url;
    });
    if (imgThumb) {
      return { title: guessedTitle, thumbnailDataUrl: imgThumb };
    }
    if (guessedTitle) {
      return { title: guessedTitle, thumbnailDataUrl: '' };
    }
  }

  return { title: '', thumbnailDataUrl: '' };
}

export async function consumePendingShare(): Promise<{
  title: string;
  text: string;
  url: string;
  imageDataUrl: string;
} | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('amj_pending_share_db', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('pending_shares')) {
          db.createObjectStore('pending_shares', { keyPath: 'id' });
        }
      };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('pending_shares')) {
          db.close();
          resolve(null);
          return;
        }
        const tx = db.transaction('pending_shares', 'readwrite');
        const store = tx.objectStore('pending_shares');
        const getReq = store.get('latest');
        getReq.onsuccess = () => {
          const val = getReq.result as
            | {
                title?: string;
                text?: string;
                url?: string;
                imageDataUrl?: string;
              }
            | undefined;
          if (val) {
            store.delete('latest');
          }
          tx.oncomplete = () => {
            db.close();
            if (!val) {
              resolve(null);
              return;
            }
            resolve({
              title: val.title || '',
              text: val.text || '',
              url: val.url || '',
              imageDataUrl: val.imageDataUrl || '',
            });
          };
        };
        getReq.onerror = () => {
          db.close();
          resolve(null);
        };
      };
    } catch {
      resolve(null);
    }
  });
}

export function extractDomain(url: string): string {
  if (isLocalMediaUrl(url) || isLocalImageUrl(url) || isPhonePath(url)) {
    return 'offline';
  }
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function formatArabicDate(ts: number): string {
  try {
    const formatted = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      numberingSystem: 'latn',
    }).format(new Date(ts));
    return formatted
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  } catch {
    return '';
  }
}

export function getDescendantFolderIds(folders: Folder[], rootId: string): Set<string> {
  const childrenMap = new Map<string, string[]>();
  for (const f of folders) {
    if (f.parentId) {
      const list = childrenMap.get(f.parentId) || [];
      list.push(f.id);
      childrenMap.set(f.parentId, list);
    }
  }
  const visited = new Set<string>();
  const stack = [...(childrenMap.get(rootId) || [])];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id) || id === rootId) continue;
    visited.add(id);
    const kids = childrenMap.get(id);
    if (kids) stack.push(...kids);
  }
  return visited;
}

export function getFolderBreadcrumb(folders: Folder[], folderId: string): Folder[] {
  const map = new Map(folders.map((f) => [f.id, f]));
  const chain: Folder[] = [];
  const visited = new Set<string>();
  let curr = map.get(folderId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.unshift(curr);
    curr = curr.parentId ? map.get(curr.parentId) : undefined;
  }
  return chain;
}

export function getFolderPathLabel(folders: Folder[], folderId: string): string {
  const chain = getFolderBreadcrumb(folders, folderId);
  return chain.map((f) => f.name).join(' › ');
}

