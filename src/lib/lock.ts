import type { Folder } from '../types';

const PIN_STORAGE_KEY = 'sharelink_pin_v1';
const PATTERN_STORAGE_KEY = 'sharelink_pattern_v1';
const APP_LOCK_KIND_KEY = 'sharelink_app_lock_kind_v1';

export type AppLockKind = 'none' | 'password' | 'pattern';

interface StoredSecret {
  salt: string;
  hash: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomSalt(): string {
  try {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return bytesToHex(arr);
  } catch {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  }
}

async function computeHash(secret: string, salt: string, scope = 'sharelink-pin'): Promise<string> {
  const input = `${salt}::${scope}::${secret}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const data = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return `s256:${bytesToHex(new Uint8Array(digest))}`;
    } catch {
      // Fallback below
    }
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fb:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function readStoredSecret(key: string): StoredSecret | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSecret>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string' && parsed.hash) {
      return { salt: parsed.salt, hash: parsed.hash };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSecret(key: string, secret: StoredSecret): void {
  localStorage.setItem(key, JSON.stringify(secret));
}

// ── Global Password / PIN (accepts numeric PINs and text passwords >= 4 chars) ──

export function hasAppPin(): boolean {
  return readStoredSecret(PIN_STORAGE_KEY) !== null;
}

export async function saveAppPin(secret: string): Promise<void> {
  const clean = secret.trim();
  if (clean.length < 4 || clean.length > 32) {
    throw new Error('Password must be 4 to 32 characters');
  }
  const salt = randomSalt();
  const hash = await computeHash(clean, salt);
  writeStoredSecret(PIN_STORAGE_KEY, { salt, hash });
}

export async function verifyAppPin(secret: string): Promise<boolean> {
  const stored = readStoredSecret(PIN_STORAGE_KEY);
  if (!stored) return false;
  const clean = secret.trim();
  if (!clean) return false;
  const hash = await computeHash(clean, stored.salt);
  return hash === stored.hash;
}

export function clearAppPin(): void {
  try {
    localStorage.removeItem(PIN_STORAGE_KEY);
    if (getAppLockKind() === 'password') {
      setAppLockKind('none');
    }
  } catch {
    // Ignore storage error
  }
}

// ── Global 3x3 Pattern Lock ──

export function normalizePattern(sequence: number[]): string {
  return sequence.filter((n) => Number.isInteger(n) && n >= 0 && n <= 8).join('-');
}

export function hasAppPattern(): boolean {
  return readStoredSecret(PATTERN_STORAGE_KEY) !== null;
}

export async function saveAppPattern(sequence: number[]): Promise<void> {
  const unique = Array.from(new Set(sequence.filter((n) => Number.isInteger(n) && n >= 0 && n <= 8)));
  if (unique.length < 4) {
    throw new Error('Pattern must connect at least 4 dots');
  }
  const salt = randomSalt();
  const hash = await computeHash(normalizePattern(unique), salt, 'sharelink-pattern');
  writeStoredSecret(PATTERN_STORAGE_KEY, { salt, hash });
}

export async function verifyAppPattern(sequence: number[]): Promise<boolean> {
  const stored = readStoredSecret(PATTERN_STORAGE_KEY);
  if (!stored) return false;
  const clean = normalizePattern(sequence);
  if (!clean) return false;
  const hash = await computeHash(clean, stored.salt, 'sharelink-pattern');
  return hash === stored.hash;
}

export function clearAppPattern(): void {
  try {
    localStorage.removeItem(PATTERN_STORAGE_KEY);
    if (getAppLockKind() === 'pattern') {
      setAppLockKind('none');
    }
  } catch {
    // Ignore storage error
  }
}

// ── App Lock Active Mode ──

export function getAppLockKind(): AppLockKind {
  try {
    const raw = localStorage.getItem(APP_LOCK_KIND_KEY);
    if (raw === 'password' || raw === 'pattern' || raw === 'none') {
      return raw;
    }
    return 'none';
  } catch {
    return 'none';
  }
}

export function setAppLockKind(kind: AppLockKind): void {
  try {
    localStorage.setItem(APP_LOCK_KIND_KEY, kind);
  } catch {
    // Ignore storage error
  }
}

export function isAppLockActive(): boolean {
  const kind = getAppLockKind();
  if (kind === 'password') return hasAppPin();
  if (kind === 'pattern') return hasAppPattern();
  return false;
}

// ── Per-Collection Custom Password ──

export function hasFolderCustomPassword(folder?: Folder | null): boolean {
  return Boolean(folder?.lockSalt && folder?.lockHash);
}

export async function createFolderPasswordHash(
  password: string
): Promise<{ lockSalt: string; lockHash: string }> {
  const clean = password.trim();
  if (clean.length < 4 || clean.length > 32) {
    throw new Error('Password must be 4 to 32 characters');
  }
  const lockSalt = randomSalt();
  const lockHash = await computeHash(clean, lockSalt, 'sharelink-folder');
  return { lockSalt, lockHash };
}

export async function verifyFolderPassword(folder: Folder, password: string): Promise<boolean> {
  if (folder.lockSalt && folder.lockHash) {
    const clean = password.trim();
    if (!clean) return false;
    const hash = await computeHash(clean, folder.lockSalt, 'sharelink-folder');
    return hash === folder.lockHash;
  }
  return verifyAppPin(password);
}

// ── Native Android Biometric Bridge ──

interface NativeAuthBridge {
  canUseDeviceAuth?: () => boolean;
  authenticateDevice?: (title: string, subtitle: string, callbackId: string) => void;
}

interface AuthWindow {
  ShareLinkNative?: NativeAuthBridge;
  __SHARELINK_AUTH_CBS__?: Record<string, (ok: boolean) => void>;
  __resolveShareLinkAuth?: (callbackId: string, ok: boolean) => void;
}

let authCbCounter = 0;

export function canUseNativeDeviceAuth(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as unknown as AuthWindow).ShareLinkNative;
  if (!bridge || typeof bridge.authenticateDevice !== 'function') return false;
  if (typeof bridge.canUseDeviceAuth === 'function') {
    try {
      return Boolean(bridge.canUseDeviceAuth());
    } catch {
      return false;
    }
  }
  return true;
}

export function authenticateNativeDevice(title: string, subtitle: string): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const win = window as unknown as AuthWindow;
  const bridge = win.ShareLinkNative;
  if (!bridge || typeof bridge.authenticateDevice !== 'function') {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    if (!win.__SHARELINK_AUTH_CBS__) {
      win.__SHARELINK_AUTH_CBS__ = {};
    }
    if (!win.__resolveShareLinkAuth) {
      win.__resolveShareLinkAuth = (id: string, ok: boolean) => {
        const cb = win.__SHARELINK_AUTH_CBS__?.[id];
        if (!cb) return;
        delete win.__SHARELINK_AUTH_CBS__?.[id];
        cb(Boolean(ok));
      };
    }
    const cbId = `auth_${Date.now()}_${++authCbCounter}`;
    const timeoutId = window.setTimeout(() => {
      if (win.__SHARELINK_AUTH_CBS__?.[cbId]) {
        delete win.__SHARELINK_AUTH_CBS__[cbId];
        resolve(false);
      }
    }, 60000);
    win.__SHARELINK_AUTH_CBS__[cbId] = (ok) => {
      window.clearTimeout(timeoutId);
      resolve(ok);
    };
    try {
      bridge.authenticateDevice?.(title, subtitle, cbId);
    } catch {
      window.clearTimeout(timeoutId);
      delete win.__SHARELINK_AUTH_CBS__[cbId];
      resolve(false);
    }
  });
}
