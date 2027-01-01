import {
  ArrowDown,
  ArrowUp,
  Headphones,
  ListVideo,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { extractDomain, isLocalMediaUrl } from '../lib/db';
import { useI18n, WesternDigits } from '../lib/i18n';
import { detectVideoUrl } from '../lib/video';
import type { Folder, LinkItem } from '../types';

interface PlayQueueModalProps {
  isOpen: boolean;
  items: LinkItem[];
  folderMap: Record<string, Folder>;
  onClose: () => void;
  onPlayFrom: (item: LinkItem) => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onRemoveItem: (linkId: string) => void;
  onClearAll: () => void;
}

export function PlayQueueModal({
  isOpen,
  items,
  folderMap,
  onClose,
  onPlayFrom,
  onMoveItem,
  onRemoveItem,
  onClearAll,
}: PlayQueueModalProps) {
  const { t } = useI18n();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-10 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t.playQueueTitle}
    >
      <div className="w-full max-w-lg max-h-[85vh] flex flex-col th-card rounded-3xl shadow-2xl overflow-hidden border th-border">
        {/* Header */}
        <div className="px-5 py-4 border-b th-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl th-pill flex items-center justify-center shrink-0">
              <ListVideo className="w-4.5 h-4.5 th-accent-text" />
            </div>
            <div className="min-w-0 flex items-center gap-2">
              <h2 className="text-[17px] font-bold th-text truncate">{t.playQueueTitle}</h2>
              {items.length > 0 && (
                <span className="text-[12px] font-bold px-2 py-0.5 rounded-lg th-pill th-muted tabular-nums shrink-0">
                  <WesternDigits text={items.length} />
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-9 h-9 rounded-full th-pill inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Actions row */}
        {items.length > 0 && (
          <div className="px-4 py-3 border-b th-border flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onPlayFrom(items[0]);
              }}
              className="flex-1 min-h-[42px] px-4 rounded-full th-cta text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>{t.playQueueNowBtn}</span>
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[42px] px-3.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>{t.clearQueueBtn}</span>
            </button>
          </div>
        )}

        {/* List */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-2">
          {items.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl th-pill mx-auto flex items-center justify-center">
                <ListVideo className="w-6 h-6 th-muted" />
              </div>
              <p className="text-[13.5px] th-muted leading-relaxed">{t.playQueueEmpty}</p>
            </div>
          ) : (
            items.map((item, idx) => {
              const info = detectVideoUrl(item.url, {
                mediaType: item.mediaType,
                mediaMime: item.mediaMime,
                mediaFileName: item.mediaFileName,
              });
              const isAudio = info?.kind === 'local-audio';
              const isLocal = isLocalMediaUrl(item.url) || Boolean(info?.isOffline);
              const domain = isLocal ? t.offlineBadge : extractDomain(item.url);
              const folderName = folderMap[item.folderId]?.name;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl th-pill p-2.5 flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPlayFrom(item);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-start cursor-pointer"
                  >
                    <span className="w-6 text-center text-[12px] font-bold th-muted tabular-nums shrink-0">
                      <WesternDigits text={idx + 1} />
                    </span>

                    <div className="w-12 h-12 rounded-xl overflow-hidden th-card border th-border flex items-center justify-center shrink-0 relative">
                      {item.img ? (
                        <img
                          src={item.img}
                          alt=""
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : isAudio ? (
                        <Headphones className="w-5 h-5 th-accent-text" />
                      ) : (
                        <Play className="w-5 h-5 th-accent-text" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold th-text truncate">
                        {item.title || domain}
                      </div>
                      <div className="text-[11.5px] th-muted truncate mt-0.5">
                        {folderName ? `${folderName} · ${domain}` : domain}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveItem(idx, -1)}
                      aria-label={t.moveUpAria}
                      className="w-8 h-8 rounded-lg th-card border th-border flex items-center justify-center cursor-pointer disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => onMoveItem(idx, 1)}
                      aria-label={t.moveDownAria}
                      className="w-8 h-8 rounded-lg th-card border th-border flex items-center justify-center cursor-pointer disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={t.removeFromQueueBtn}
                      className="w-8 h-8 rounded-lg hover:bg-rose-50 text-rose-500 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
