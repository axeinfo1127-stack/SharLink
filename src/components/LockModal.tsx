import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Fingerprint, Grid3X3, Lock, ShieldCheck, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import {
  authenticateNativeDevice,
  canUseNativeDeviceAuth,
  clearAppPattern,
  clearAppPin,
  createFolderPasswordHash,
  getAppLockKind,
  hasAppPattern,
  hasAppPin,
  hasFolderCustomPassword,
  saveAppPattern,
  saveAppPin,
  setAppLockKind,
  verifyAppPattern,
  verifyAppPin,
  verifyFolderPassword,
} from '../lib/lock';
import type { Folder } from '../types';
import { PatternLockPad } from './PatternLockPad';

export type LockModalMode =
  | 'unlock'
  | 'setup'
  | 'change'
  | 'remove'
  | 'setup-pattern'
  | 'change-pattern'
  | 'remove-pattern'
  | 'setup-folder'
  | 'unlock-folder'
  | 'remove-folder';

interface LockModalProps {
  isOpen: boolean;
  mode: LockModalMode;
  targetName?: string;
  targetFolder?: Folder;
  onClose: () => void;
  onSuccess: (folderLockUpdate?: { lockSalt?: string; lockHash?: string }) => void;
}

export function LockModal({
  isOpen,
  mode,
  targetName = '',
  targetFolder,
  onClose,
  onSuccess,
}: LockModalProps) {
  const { t } = useI18n();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [patternStep, setPatternStep] = useState<'current' | 'draw' | 'confirm'>('draw');
  const [draftPattern, setDraftPattern] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const biometricAvailable = canUseNativeDeviceAuth();
  const pinExists = hasAppPin();
  const patternExists = hasAppPattern();
  const folderHasCustomPwd = hasFolderCustomPassword(targetFolder);
  const globalKind = getAppLockKind();

  const isPatternMode =
    mode === 'setup-pattern' ||
    mode === 'change-pattern' ||
    mode === 'remove-pattern' ||
    (mode === 'unlock' && !folderHasCustomPwd && globalKind === 'pattern' && patternExists);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setShowPwd(false);
    setDraftPattern([]);
    setError('');
    setBusy(false);
    if (mode === 'change-pattern' || mode === 'remove-pattern' || mode === 'unlock') {
      setPatternStep('current');
    } else {
      setPatternStep('draw');
    }
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const displayName = targetFolder?.name || targetName;

  const title =
    mode === 'unlock'
      ? t.lockModalUnlockTitle(displayName)
      : mode === 'setup'
        ? t.lockModalSetupTitle
        : mode === 'change'
          ? t.lockModalChangeTitle
          : mode === 'remove'
            ? t.lockModalRemoveTitle
            : mode === 'setup-pattern'
              ? t.patternSetBtn
              : mode === 'change-pattern'
                ? t.patternChangeBtn
                : mode === 'remove-pattern'
                  ? t.patternRemoveBtn
                  : mode === 'setup-folder'
                    ? t.folderPasswordSetupTitle(displayName)
                    : mode === 'unlock-folder'
                      ? t.folderPasswordUnlockTitle(displayName)
                      : t.folderPasswordRemoveTitle(displayName);

  const handleBiometric = async () => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const ok = await authenticateNativeDevice(title, t.securitySectionDesc);
      if (ok) {
        if (mode === 'remove') clearAppPin();
        if (mode === 'remove-pattern') clearAppPattern();
        onSuccess(mode === 'remove-folder' ? { lockSalt: undefined, lockHash: undefined } : undefined);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePatternComplete = async (seq: number[]) => {
    if (busy) return;
    setError('');
    if (seq.length < 4) {
      setError(t.patternTooShortError);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'unlock') {
        const ok = await verifyAppPattern(seq);
        if (!ok) {
          setError(t.patternWrongError);
          return;
        }
        onSuccess();
        return;
      }

      if (mode === 'remove-pattern') {
        const ok = await verifyAppPattern(seq);
        if (!ok) {
          setError(t.patternWrongError);
          return;
        }
        clearAppPattern();
        onSuccess();
        return;
      }

      if (patternStep === 'current') {
        const ok = await verifyAppPattern(seq);
        if (!ok) {
          setError(t.patternWrongError);
          return;
        }
        setPatternStep('draw');
        return;
      }

      if (patternStep === 'draw') {
        setDraftPattern(seq);
        setPatternStep('confirm');
        return;
      }

      // confirm
      if (seq.join('-') !== draftPattern.join('-')) {
        setError(t.patternMismatchError);
        setDraftPattern([]);
        setPatternStep('draw');
        return;
      }
      await saveAppPattern(seq);
      setAppLockKind('pattern');
      onSuccess();
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (mode === 'unlock-folder' && targetFolder) {
        const ok = await verifyFolderPassword(targetFolder, currentPin);
        if (!ok) {
          setError(t.lockPinWrongError);
          return;
        }
        onSuccess();
        return;
      }

      if (mode === 'remove-folder' && targetFolder) {
        const ok = await verifyFolderPassword(targetFolder, currentPin);
        if (!ok) {
          setError(t.lockPinWrongError);
          return;
        }
        onSuccess({ lockSalt: undefined, lockHash: undefined });
        return;
      }

      if (mode === 'setup-folder') {
        const cleanNew = newPin.trim();
        const cleanConfirm = confirmPin.trim();
        if (cleanNew.length < 4) {
          setError(t.passwordMinLengthError);
          return;
        }
        if (cleanNew !== cleanConfirm) {
          setError(t.lockPinMismatchError);
          return;
        }
        const hashed = await createFolderPasswordHash(cleanNew);
        onSuccess(hashed);
        return;
      }

      if (mode === 'unlock') {
        const ok =
          targetFolder && folderHasCustomPwd
            ? await verifyFolderPassword(targetFolder, currentPin)
            : await verifyAppPin(currentPin);
        if (!ok) {
          setError(t.lockPinWrongError);
          return;
        }
        onSuccess();
        return;
      }

      if (mode === 'remove') {
        const ok = await verifyAppPin(currentPin);
        if (!ok) {
          setError(t.lockPinWrongError);
          return;
        }
        clearAppPin();
        onSuccess();
        return;
      }

      if (mode === 'change') {
        const ok = await verifyAppPin(currentPin);
        if (!ok) {
          setError(t.lockPinWrongError);
          return;
        }
      }

      const cleanNew = newPin.trim();
      const cleanConfirm = confirmPin.trim();
      if (cleanNew.length < 4) {
        setError(t.passwordMinLengthError);
        return;
      }
      if (cleanNew !== cleanConfirm) {
        setError(t.lockPinMismatchError);
        return;
      }
      await saveAppPin(cleanNew);
      if (mode === 'setup' || mode === 'change') {
        setAppLockKind('password');
      }
      onSuccess();
    } finally {
      setBusy(false);
    }
  };

  const showCurrentField =
    mode === 'unlock' ||
    mode === 'change' ||
    mode === 'remove' ||
    mode === 'unlock-folder' ||
    mode === 'remove-folder';
  const showNewFields = mode === 'setup' || mode === 'change' || mode === 'setup-folder';

  const patternPromptText =
    patternStep === 'current'
      ? t.patternCurrentPrompt
      : patternStep === 'confirm'
        ? t.patternConfirmPrompt
        : t.patternDrawPrompt;

  return (
    <div
      className="fixed inset-0 z-[90] th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-modal-title"
    >
      <div className="w-full sm:max-w-sm th-sheet rounded-3xl sm:rounded-2xl p-5 shadow-2xl">
        <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-9 h-9 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
              {isPatternMode ? (
                <Grid3X3 className="w-4 h-4" />
              ) : mode === 'unlock' || mode === 'unlock-folder' ? (
                <Lock className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
            </span>
            <h2 id="lock-modal-title" className="text-[16px] font-bold th-text truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {isPatternMode ? (
          <div className="space-y-3">
            <p className="text-[13px] font-semibold th-muted text-center">{patternPromptText}</p>
            <PatternLockPad
              onComplete={(seq) => void handlePatternComplete(seq)}
              error={Boolean(error)}
              disabled={busy}
            />
            {error && (
              <p role="alert" className="text-[13px] font-semibold text-rose-600 text-center">
                {error}
              </p>
            )}
            {(mode === 'unlock' || mode === 'remove-pattern') && biometricAvailable && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleBiometric()}
                className="w-full min-h-[44px] px-4 rounded-xl th-pill text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Fingerprint className="w-5 h-5 th-accent-text shrink-0" />
                <span>{t.lockUseBiometricBtn}</span>
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            {showCurrentField && (pinExists || folderHasCustomPwd) && (
              <div>
                <label className="block text-[12.5px] font-semibold th-muted mb-1">
                  {t.lockPinCurrentLabel}
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    dir="ltr"
                    maxLength={32}
                    autoFocus
                    value={currentPin}
                    onChange={(e) => {
                      setCurrentPin(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[44px] ps-4 pe-10 rounded-xl th-input border border-transparent text-center text-[16px] tracking-wider focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'Hide' : 'Show'}
                    className="absolute inset-y-0 end-2 flex items-center px-1 th-muted cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {showNewFields && (
              <>
                <div>
                  <label className="block text-[12.5px] font-semibold th-muted mb-1">
                    {t.lockPinNewLabel}
                  </label>
                  <div className="relative">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      dir="ltr"
                      maxLength={32}
                      autoFocus={mode === 'setup' || mode === 'setup-folder'}
                      value={newPin}
                      onChange={(e) => {
                        setNewPin(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder={t.passwordPlaceholder}
                      className="w-full min-h-[44px] ps-4 pe-10 rounded-xl th-input border border-transparent text-center text-[16px] tracking-wider focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label={showPwd ? 'Hide' : 'Show'}
                      className="absolute inset-y-0 end-2 flex items-center px-1 th-muted cursor-pointer"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold th-muted mb-1">
                    {t.lockPinConfirmLabel}
                  </label>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    dir="ltr"
                    maxLength={32}
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[44px] px-4 rounded-xl th-input border border-transparent text-center text-[16px] tracking-wider focus:outline-none"
                  />
                </div>
              </>
            )}

            {error && (
              <p role="alert" className="text-[13px] font-semibold text-rose-600 text-center">
                {error}
              </p>
            )}

            {(mode === 'unlock' || mode === 'remove' || mode === 'unlock-folder' || mode === 'remove-folder') &&
              biometricAvailable && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBiometric()}
                  className="w-full min-h-[44px] px-4 rounded-xl th-pill text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Fingerprint className="w-5 h-5 th-accent-text shrink-0" />
                  <span>{t.lockUseBiometricBtn}</span>
                </button>
              )}

            {(showNewFields || pinExists || folderHasCustomPwd) && (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 min-h-[44px] px-4 rounded-full th-cta disabled:opacity-60 text-[14.5px] font-semibold cursor-pointer"
                >
                  {t.lockConfirmBtn}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="min-h-[44px] px-4 rounded-full th-pill text-[14px] font-medium cursor-pointer"
                >
                  {t.cancel}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
