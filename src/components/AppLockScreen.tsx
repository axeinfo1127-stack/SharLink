import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Fingerprint, Lock } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import {
  authenticateNativeDevice,
  canUseNativeDeviceAuth,
  getAppLockKind,
  verifyAppPattern,
  verifyAppPin,
} from '../lib/lock';
import { PatternLockPad } from './PatternLockPad';

interface AppLockScreenProps {
  onUnlock: () => void;
}

export function AppLockScreen({ onUnlock }: AppLockScreenProps) {
  const { t, dir } = useI18n();
  const lockKind = getAppLockKind();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const biometricAvailable = canUseNativeDeviceAuth();

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password.trim()) return;
    setError('');
    setBusy(true);
    try {
      const ok = await verifyAppPin(password);
      if (ok) {
        onUnlock();
      } else {
        setError(t.lockPinWrongError);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePatternComplete = async (seq: number[]) => {
    if (busy) return;
    if (seq.length < 4) {
      setError(t.patternTooShortError);
      return;
    }
    setError('');
    setBusy(true);
    try {
      const ok = await verifyAppPattern(seq);
      if (ok) {
        onUnlock();
      } else {
        setError(t.patternWrongError);
        try {
          navigator.vibrate?.([30, 50, 30]);
        } catch {
          // Ignore vibration errors
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBiometric = async () => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const ok = await authenticateNativeDevice(t.appLockScreenTitle, t.appLockScreenSubtitle);
      if (ok) {
        onUnlock();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[120] th-page flex flex-col items-center justify-center p-6 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={t.appLockScreenTitle}
    >
      <div className="w-full max-w-xs space-y-5 text-center">
        <div className="flex flex-col items-center gap-2.5">
          <div className="w-16 h-16 rounded-2xl th-accent-soft flex items-center justify-center shadow-sm">
            <Lock className="w-7 h-7 th-accent-text" />
          </div>
          <div>
            <h1 className="text-[20px] font-bold th-text">{t.appLockScreenTitle}</h1>
            <p className="text-[13px] th-muted mt-1 leading-relaxed">
              {t.appLockScreenSubtitle}
            </p>
          </div>
        </div>

        {lockKind === 'pattern' ? (
          <div className="space-y-3">
            <PatternLockPad
              onComplete={(seq) => void handlePatternComplete(seq)}
              error={Boolean(error)}
              disabled={busy}
            />
            {error && (
              <p role="alert" className="text-[13px] font-semibold text-rose-600">
                {error}
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3">
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder={t.passwordPlaceholder}
                className="w-full min-h-[48px] ps-4 pe-11 rounded-2xl th-input border th-border text-center text-[17px] tracking-wider focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide' : 'Show'}
                className="absolute inset-y-0 end-2 flex items-center px-1.5 th-muted cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-[13px] font-semibold text-rose-600">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || !password.trim()}
              className="w-full min-h-[46px] rounded-full th-cta disabled:opacity-60 text-[15px] font-semibold cursor-pointer"
            >
              {t.lockConfirmBtn}
            </button>
          </form>
        )}

        {biometricAvailable && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBiometric()}
            className="w-full min-h-[44px] px-4 rounded-full th-pill text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Fingerprint className="w-5 h-5 th-accent-text shrink-0" />
            <span>{t.lockUseBiometricBtn}</span>
          </button>
        )}
      </div>
    </div>
  );
}
