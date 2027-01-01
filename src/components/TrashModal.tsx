import { useState } from 'react';
import { FolderOpen, Link2, RotateCcw, Trash2, X } from 'lucide-react';
import { extractDomain, TRASH_RETENTION_MS } from '../lib/db';
import { useI18n, WesternDigits } from '../lib/i18n';
import type { Folder, LinkItem } from '../types';

interface TrashModalProps {
  isOpen: boolean;
  trashedFolders: Folder[];
  trashedLinks: LinkItem[];
  onClose: () => void;
  onRestoreFolder: (folder: Folder) => void;
  onRestoreLink: (link: LinkItem) => void;
  onDeleteFolderForever: (folder: Folder) => void;
  onDeleteLinkForever: (link: LinkItem) => void;
  onEmptyTrash: () => void;
}

function getDaysLeft(deletedAt?: number): number {
  if (!deletedAt) return 30;
  const remainingMs = deletedAt + TRASH_RETENTION_MS - Date.now();
  return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export function TrashModal({
  isOpen,
  trashedFolders,
  trashedLinks,
  onClose,
  onRestoreFolder,
  onRestoreLink,
  onDeleteFolderForever,
  onDeleteLinkForever,
  onEmptyTrash,
}: TrashModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'links' | 'folders'>('links');
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  if (!isOpen) return null;

  const total = trashedFolders.length + trashedLinks.length;
  const activeTab =
    tab === 'links' && trashedLinks.length === 0 && trashedFolders.length > 0
      ? 'folders'
      : tab === 'folders' && trashedFolders.length === 0 && trashedLinks.length > 0
        ? 'links'
        : tab;

  return (
    <div
      className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-10 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setConfirmEmpty(false);
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="trash-modal-title"
    >
      <div className="w-full sm:max-w-lg th-sheet rounded-3xl sm:rounded-2xl p-5 max-h-[85vh] flex flex-col shadow-2xl">
        <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-start justify-between gap-2 mb-3 shrink-0">
          <div className="min-w-0">
            <h2 id="trash-modal-title" className="text-[18px] font-bold th-text flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-500 shrink-0" />
              <span className="truncate">{t.trashTitle}</span>
            </h2>
            <p className="text-[12.5px] th-muted mt-0.5">
              <WesternDigits text={t.trashSubtitle} />
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmEmpty(false);
              onClose();
            }}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {total > 0 && (
          <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTab('links')}
                className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-semibold cursor-pointer transition-colors ${
                  activeTab === 'links' ? 'th-cta' : 'th-pill'
                }`}
              >
                <WesternDigits text={t.trashLinksTab(trashedLinks.length)} />
              </button>
              <button
                type="button"
                onClick={() => setTab('folders')}
                className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-semibold cursor-pointer transition-colors ${
                  activeTab === 'folders' ? 'th-cta' : 'th-pill'
                }`}
              >
                <WesternDigits text={t.trashFoldersTab(trashedFolders.length)} />
              </button>
            </div>

            {!confirmEmpty ? (
              <button
                type="button"
                onClick={() => setConfirmEmpty(true)}
                className="min-h-[34px] px-3 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 text-[12px] font-semibold cursor-pointer shrink-0"
              >
                {t.trashEmptyAllBtn}
              </button>
            ) : null}
          </div>
        )}

        {confirmEmpty && (
          <div className="mb-3 p-3 rounded-2xl bg-rose-50 border border-rose-200 shrink-0">
            <div className="text-[13.5px] font-bold text-rose-700">{t.trashEmptyConfirmTitle}</div>
            <p className="text-[12px] text-rose-700/90 mt-0.5 leading-relaxed">
              <WesternDigits text={t.trashEmptyConfirmMsg} />
            </p>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={() => {
                  onEmptyTrash();
                  setConfirmEmpty(false);
                }}
                className="min-h-[36px] px-3.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[12.5px] font-semibold cursor-pointer"
              >
                {t.trashDeleteForeverBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfirmEmpty(false)}
                className="min-h-[36px] px-3.5 rounded-full th-pill text-[12.5px] font-semibold cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {total === 0 ? (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-full th-pill mx-auto flex items-center justify-center mb-3">
                <Trash2 className="w-5 h-5 th-muted" />
              </div>
              <div className="text-[15px] font-bold th-text">{t.trashEmpty}</div>
              <p className="text-[12.5px] th-muted mt-1 max-w-xs mx-auto">
                <WesternDigits text={t.trashRetentionHint} />
              </p>
            </div>
          ) : activeTab === 'links' ? (
            trashedLinks.length === 0 ? (
              <div className="py-10 text-center text-[13.5px] th-muted">{t.trashEmpty}</div>
            ) : (
              trashedLinks.map((link) => {
                const daysLeft = getDaysLeft(link.deletedAt);
                return (
                  <div
                    key={link.id}
                    className="p-3 rounded-2xl th-pill flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="w-9 h-9 rounded-xl bg-black/10 flex items-center justify-center shrink-0">
                        <Link2 className="w-4 h-4 th-muted" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold th-text truncate">
                          {link.title}
                        </div>
                        <div className="text-[11.5px] th-muted truncate tabular-nums">
                          <WesternDigits
                            text={`${extractDomain(link.url)} · ${t.trashDaysLeft(daysLeft)}`}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestoreLink(link)}
                        aria-label={t.trashRestoreBtn}
                        title={t.trashRestoreBtn}
                        className="w-8 h-8 rounded-full th-cta flex items-center justify-center cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLinkForever(link)}
                        aria-label={t.trashDeleteForeverBtn}
                        title={t.trashDeleteForeverBtn}
                        className="w-8 h-8 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : trashedFolders.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] th-muted">{t.trashEmpty}</div>
          ) : (
            trashedFolders.map((folder) => {
              const daysLeft = getDaysLeft(folder.deletedAt);
              return (
                <div
                  key={folder.id}
                  className="p-3 rounded-2xl th-pill flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0"
                      style={{ backgroundColor: `${folder.color}28` }}
                    >
                      {folder.icon || <FolderOpen className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold th-text truncate">
                        {folder.name}
                      </div>
                      <div className="text-[11.5px] th-muted truncate tabular-nums">
                        <WesternDigits text={t.trashDaysLeft(daysLeft)} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreFolder(folder)}
                      aria-label={t.trashRestoreBtn}
                      title={t.trashRestoreBtn}
                      className="w-8 h-8 rounded-full th-cta flex items-center justify-center cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFolderForever(folder)}
                      aria-label={t.trashDeleteForeverBtn}
                      title={t.trashDeleteForeverBtn}
                      className="w-8 h-8 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
