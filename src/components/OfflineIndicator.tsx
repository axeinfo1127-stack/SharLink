import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useI18n } from '../lib/i18n';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t, isRTL } = useI18n();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 z-40 flex items-center gap-2 rounded-full bg-amber-50 border border-amber-300 shadow-sm px-3.5 py-2 text-xs font-semibold text-amber-900 ${
        isRTL ? 'right-4' : 'left-4'
      }`}
    >
      <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
      <span>{t.offlineBanner}</span>
    </div>
  );
}
