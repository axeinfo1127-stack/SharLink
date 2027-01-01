import { useState } from 'react';
import { Download, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../lib/i18n';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useI18n();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t.installApp}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="min-h-[38px] px-3.5 py-1.5 rounded-full th-pill text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 th-accent-text shrink-0" />
          <span>{isIOS ? t.installOnIOS : t.installForShare}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full sm:max-w-md th-sheet rounded-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl">
            <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between mb-4 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-full th-accent-soft flex items-center justify-center shrink-0">
                  <Share2 className="w-4 h-4" />
                </span>
                <h2 id="pwa-guide-title" className="text-[16.5px] font-bold th-text">
                  {isIOS ? t.pwaGuideTitleIOS : t.pwaGuideTitleAndroid}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={t.close}
                className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-[14px] th-text leading-relaxed list-decimal list-inside mb-5">
                <li>{t.iosStep1}</li>
                <li>{t.iosStep2}</li>
                <li>{t.iosStep3}</li>
              </ol>
            ) : (
              <div className="space-y-3 text-[14px] th-text leading-relaxed mb-5">
                <p>{t.androidIntro}</p>
                <ol className="space-y-2 list-decimal list-inside">
                  <li>{t.androidStep1}</li>
                  <li>{t.androidStep2}</li>
                  <li>{t.androidStep3}</li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-full th-cta text-[15px] font-semibold cursor-pointer transition-colors"
            >
              {t.gotIt}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
