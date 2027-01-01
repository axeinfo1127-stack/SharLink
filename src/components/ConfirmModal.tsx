import { AlertTriangle } from 'lucide-react';
import { useI18n } from '../lib/i18n';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel,
  isBusy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] th-overlay flex items-center justify-center p-4"
      onClick={(e) => {
        if (!isBusy && e.target === e.currentTarget) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-desc"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm th-sheet rounded-2xl p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3 mb-5">
          <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 id="confirm-title" className="text-[17px] font-bold th-text mb-1">
              {title}
            </h2>
            <p id="confirm-desc" className="text-[14px] th-muted leading-relaxed break-words">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 active:bg-rose-800 disabled:opacity-60 text-white text-[15px] font-semibold transition-colors cursor-pointer"
          >
            {isBusy ? t.deleting : confirmLabel || t.delete}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-full th-pill disabled:opacity-60 text-[15px] font-medium transition-colors cursor-pointer"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
