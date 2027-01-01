import { useState } from 'react';
import {
  FolderPlus,
  Home,
  Link2,
  ListVideo,
  Plus,
  Search,
  Settings,
  Share2,
  X,
} from 'lucide-react';
import { useI18n, WesternDigits } from '../lib/i18n';

interface BottomNavBarProps {
  activeTab: 'home' | 'search';
  queueCount: number;
  onGoHome: () => void;
  onToggleSearch: () => void;
  onOpenQueue: () => void;
  onOpenSettings: () => void;
  onNewLink: () => void;
  onNewFolder: () => void;
  onPasteShare: () => void;
  onImportPlaylist: () => void;
}

export function BottomNavBar({
  activeTab,
  queueCount,
  onGoHome,
  onToggleSearch,
  onOpenQueue,
  onOpenSettings,
  onNewLink,
  onNewFolder,
  onPasteShare,
  onImportPlaylist,
}: BottomNavBarProps) {
  const { t } = useI18n();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const runAction = (fn: () => void) => {
    setQuickAddOpen(false);
    fn();
  };

  return (
    <>
      {quickAddOpen && (
        <div
          className="fixed inset-0 z-40 th-overlay flex items-end justify-center p-3 pb-24"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickAddOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={t.navAdd}
        >
          <div className="w-full max-w-sm th-sheet rounded-3xl p-3 shadow-2xl space-y-1.5">
            <div className="flex items-center justify-between px-2 pt-1 pb-1.5">
              <span className="text-[14.5px] font-bold th-text">{t.navAdd}</span>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                aria-label={t.close}
                className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => runAction(onNewLink)}
                className="min-h-[68px] p-3 rounded-2xl th-pill flex flex-col items-start justify-between gap-2 text-start cursor-pointer transition-colors active:scale-[0.98]"
              >
                <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center">
                  <Link2 className="w-4 h-4" />
                </span>
                <span className="text-[13px] font-semibold th-text leading-tight">
                  {t.saveLinkShort}
                </span>
              </button>
              <button
                type="button"
                onClick={() => runAction(onNewFolder)}
                className="min-h-[68px] p-3 rounded-2xl th-pill flex flex-col items-start justify-between gap-2 text-start cursor-pointer transition-colors active:scale-[0.98]"
              >
                <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center">
                  <FolderPlus className="w-4 h-4" />
                </span>
                <span className="text-[13px] font-semibold th-text leading-tight">
                  {t.newCollectionShort}
                </span>
              </button>
              <button
                type="button"
                onClick={() => runAction(onPasteShare)}
                className="min-h-[68px] p-3 rounded-2xl th-pill flex flex-col items-start justify-between gap-2 text-start cursor-pointer transition-colors active:scale-[0.98]"
              >
                <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center">
                  <Share2 className="w-4 h-4" />
                </span>
                <span className="text-[13px] font-semibold th-text leading-tight">
                  {t.pasteShare}
                </span>
              </button>
              <button
                type="button"
                onClick={() => runAction(onImportPlaylist)}
                className="min-h-[68px] p-3 rounded-2xl th-pill flex flex-col items-start justify-between gap-2 text-start cursor-pointer transition-colors active:scale-[0.98]"
              >
                <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center">
                  <ListVideo className="w-4 h-4" />
                </span>
                <span className="text-[13px] font-semibold th-text leading-tight">
                  {t.playlistImportBtn}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label={t.navHome}
        className="mc-bottom-nav fixed bottom-0 inset-x-0 z-30 border-t th-border px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        style={{
          background: 'var(--th-surface-solid)',
          backdropFilter: 'var(--th-glass-filter)',
          WebkitBackdropFilter: 'var(--th-glass-filter)',
        }}
      >
        <div className="max-w-2xl mx-auto grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={onGoHome}
            aria-current={activeTab === 'home' ? 'page' : undefined}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-2xl cursor-pointer transition-colors ${
              activeTab === 'home' ? 'mc-nav-pill-active th-accent-text font-semibold' : 'th-muted hover:opacity-85'
            }`}
          >
            <Home className="w-[21px] h-[21px]" />
            <span className="text-[10.5px] leading-none whitespace-nowrap">{t.navHome}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSearch}
            aria-current={activeTab === 'search' ? 'page' : undefined}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-2xl cursor-pointer transition-colors ${
              activeTab === 'search' ? 'mc-nav-pill-active th-accent-text font-semibold' : 'th-muted hover:opacity-85'
            }`}
          >
            <Search className="w-[21px] h-[21px]" />
            <span className="text-[10.5px] leading-none whitespace-nowrap">{t.navSearch}</span>
          </button>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setQuickAddOpen((v) => !v)}
              aria-label={t.navAdd}
              aria-expanded={quickAddOpen}
              className="mc-fab-btn w-12 h-12 -mt-5 rounded-2xl th-cta shadow-lg flex items-center justify-center cursor-pointer transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)]"
            >
              <Plus
                className={`w-6 h-6 transition-transform duration-150 ${
                  quickAddOpen ? 'rotate-45' : ''
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenQueue}
            className="relative min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl th-muted hover:opacity-85 cursor-pointer transition-colors"
          >
            <span className="relative inline-flex">
              <ListVideo className="w-[21px] h-[21px]" />
              {queueCount > 0 && (
                <span className="absolute -top-1.5 -end-2.5 min-w-[16px] h-[16px] px-1 rounded-full th-cta text-[10px] font-bold leading-none flex items-center justify-center tabular-nums">
                  <WesternDigits text={queueCount} />
                </span>
              )}
            </span>
            <span className="text-[10.5px] leading-none whitespace-nowrap">{t.navQueue}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl th-muted hover:opacity-85 cursor-pointer transition-colors"
          >
            <Settings className="w-[21px] h-[21px]" />
            <span className="text-[10.5px] leading-none whitespace-nowrap">{t.navSettings}</span>
          </button>
        </div>
      </nav>
    </>
  );
}
