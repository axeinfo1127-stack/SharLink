import { Bookmark, ExternalLink, RefreshCw, X } from 'lucide-react';
import { extractDomain } from '../lib/db';
import { useI18n } from '../lib/i18n';
import type { Folder, LinkItem } from '../types';

interface RandomLinkModalProps {
  link: LinkItem | null;
  folder?: Folder;
  onClose: () => void;
  onShuffle: () => void;
  onOpen: (link: LinkItem) => void;
}

export function RandomLinkModal({
  link,
  folder,
  onClose,
  onShuffle,
  onOpen,
}: RandomLinkModalProps) {
  const { t, formatDate } = useI18n();
  if (!link) return null;

  return (
    <div
      className="fixed inset-0 z-50 th-overlay flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t.randomLinkTitle}
    >
      <div className="w-full max-w-sm th-sheet rounded-3xl overflow-hidden shadow-2xl">
        <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 border-b th-border">
          <h3 className="text-[15.5px] font-bold th-text truncate">{t.randomLinkTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-neutral-100">
            {link.img ? (
              <img
                src={link.img}
                alt={link.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center text-white"
                style={{
                  background: `linear-gradient(135deg, ${folder?.color || '#334155'}, #0f172a)`,
                }}
              >
                <Bookmark className="w-9 h-9 fill-current opacity-85" />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <h4 className="text-[16px] font-bold th-text leading-snug line-clamp-2">
              {link.title}
            </h4>
            <p className="text-[12.5px] th-muted truncate tabular-nums">
              {folder?.name || t.collectionFallback}
              <span aria-hidden="true"> · </span>
              <span className="font-mono-ltr">{extractDomain(link.url)}</span>
              {link.ts ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{formatDate(link.ts)}</span>
                </>
              ) : null}
            </p>
            {link.note && (
              <p className="text-[13px] th-muted line-clamp-2 pt-0.5">{link.note}</p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onShuffle}
              className="min-h-[42px] px-4 rounded-full th-pill text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{t.randomLinkShuffleBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpen(link)}
              className="flex-1 min-h-[42px] px-4 rounded-full th-cta text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{t.openLink}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
