import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  FolderPlus,
  ListVideo,
  Loader2,
  X,
} from 'lucide-react';
import { getFolderPathLabel, normalizeUrl } from '../lib/db';
import { useI18n } from '../lib/i18n';
import {
  fetchYouTubePlaylist,
  isYouTubePlaylistUrl,
  type YouTubePlaylistVideoItem,
} from '../lib/youtubePlaylist';
import type { Folder, LinkItem } from '../types';

interface PlaylistImportModalProps {
  isOpen: boolean;
  initialUrl?: string;
  syncTargetFolder?: Folder | null;
  folders: Folder[];
  existingLinks: LinkItem[];
  defaultFolderId: string;
  onClose: () => void;
  onImport: (payload: {
    items: YouTubePlaylistVideoItem[];
    createNewFolder: boolean;
    newFolderName: string;
    targetFolderId: string;
    playlistId: string;
    playlistUrl: string;
  }) => Promise<void>;
}

export function PlaylistImportModal({
  isOpen,
  initialUrl = '',
  syncTargetFolder = null,
  folders,
  existingLinks,
  defaultFolderId,
  onClose,
  onImport,
}: PlaylistImportModalProps) {
  const { t } = useI18n();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [playlistId, setPlaylistId] = useState('');
  const [items, setItems] = useState<YouTubePlaylistVideoItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [createNewFolder, setCreateNewFolder] = useState(true);
  const [newFolderName, setNewFolderName] = useState('');
  const [targetFolderId, setTargetFolderId] = useState('gen');

  const existingUrlSet = useMemo(() => {
    const s = new Set<string>();
    for (const l of existingLinks) {
      s.add(normalizeUrl(l.url));
    }
    return s;
  }, [existingLinks]);

  const loadPlaylist = async (targetUrl: string) => {
    const trimmed = targetUrl.trim();
    if (!isYouTubePlaylistUrl(trimmed)) {
      setError(t.playlistInvalidUrl);
      return;
    }
    setLoading(true);
    setError('');
    setItems([]);
    setSelectedIds(new Set());
    try {
      const res = await fetchYouTubePlaylist(trimmed);
      if (res.error || res.items.length === 0) {
        if (res.error === 'invalid_url') {
          setError(t.playlistInvalidUrl);
        } else if (res.error === 'empty_or_private') {
          setError(t.playlistEmptyError);
        } else {
          setError(t.playlistFetchError);
        }
        return;
      }
      setPlaylistTitle(res.title);
      setPlaylistId(res.playlistId);
      setNewFolderName(res.title);
      setItems(res.items);
      // Pre-select only videos not already saved
      const nextSelected = new Set<string>();
      for (const it of res.items) {
        if (!existingUrlSet.has(normalizeUrl(it.url))) {
          nextSelected.add(it.videoId);
        }
      }
      setSelectedIds(nextSelected);
    } catch {
      setError(t.playlistFetchError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setItems([]);
    setPlaylistTitle('');
    setPlaylistId('');
    setSelectedIds(new Set());
    if (syncTargetFolder) {
      setCreateNewFolder(false);
      setTargetFolderId(syncTargetFolder.id);
    } else {
      setCreateNewFolder(true);
      const fallbackId =
        defaultFolderId !== 'all' && folders.some((f) => f.id === defaultFolderId)
          ? defaultFolderId
          : folders[0]?.id || 'gen';
      setTargetFolderId(fallbackId);
    }
    setNewFolderName('');
    const urlToLoad = initialUrl || syncTargetFolder?.sourcePlaylistUrl || '';
    setUrl(urlToLoad);
    if (urlToLoad && isYouTubePlaylistUrl(urlToLoad)) {
      void loadPlaylist(urlToLoad);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialUrl, syncTargetFolder]);

  if (!isOpen) return null;

  const toggleItem = (videoId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(videoId)) next.delete(videoId);
      else next.add(videoId);
      return next;
    });
  };

  const allSelected = items.length > 0 && selectedIds.size === items.length;

  const handleToggleAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((it) => it.videoId)));
    }
  };

  const handleFetchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    void loadPlaylist(url);
  };

  const handleImportClick = async () => {
    if (importing || selectedIds.size === 0) return;
    const chosen = items.filter((it) => selectedIds.has(it.videoId));
    if (chosen.length === 0) return;
    setImporting(true);
    try {
      await onImport({
        items: chosen,
        createNewFolder,
        newFolderName: newFolderName.trim() || playlistTitle || 'YouTube Playlist',
        targetFolderId,
        playlistId,
        playlistUrl: url.trim(),
      });
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-import-title"
    >
      <div className="w-full sm:max-w-lg th-sheet rounded-3xl sm:rounded-2xl p-5 max-h-[86vh] flex flex-col shadow-2xl">
        <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

        <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ListVideo className="w-5 h-5 th-accent-text shrink-0" />
            <h2 id="playlist-import-title" className="text-[17px] font-bold th-text truncate">
              {t.playlistImportTitle}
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

        <form onSubmit={handleFetchSubmit} className="flex items-center gap-2 shrink-0">
          <input
            type="url"
            dir="ltr"
            required
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError('');
            }}
            placeholder="https://www.youtube.com/playlist?list=..."
            aria-label={t.playlistUrlLabel}
            className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl th-input border border-transparent text-[13.5px] font-mono-ltr focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !url.trim()}
            className="min-h-[42px] px-4 rounded-xl th-cta disabled:opacity-60 text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
            <span>{t.playlistFetchBtn}</span>
          </button>
        </form>

        {loading && (
          <div className="py-10 flex flex-col items-center gap-2.5 text-[13.5px] th-muted">
            <Loader2 className="w-6 h-6 animate-spin th-accent-text" />
            <span>{t.playlistFetching}</span>
          </div>
        )}

        {error && !loading && (
          <div
            role="alert"
            className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[13px] flex items-start gap-2 shrink-0"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!loading && items.length > 0 && (
          <>
            <div className="mt-3 pt-3 border-t th-border space-y-2.5 shrink-0">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreateNewFolder(true)}
                  aria-pressed={createNewFolder}
                  className={`min-h-[38px] px-2.5 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    createNewFolder ? 'th-cta' : 'th-pill'
                  }`}
                >
                  <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.playlistNewFolderOption}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateNewFolder(false)}
                  aria-pressed={!createNewFolder}
                  className={`min-h-[38px] px-2.5 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    !createNewFolder ? 'th-cta' : 'th-pill'
                  }`}
                >
                  <span className="truncate">{t.playlistExistingFolderOption}</span>
                </button>
              </div>

              {createNewFolder ? (
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={t.playlistFolderNameLabel}
                  aria-label={t.playlistFolderNameLabel}
                  className="w-full min-h-[40px] px-3 rounded-xl th-input border border-transparent text-[14px] focus:outline-none"
                />
              ) : (
                <select
                  value={targetFolderId}
                  onChange={(e) => setTargetFolderId(e.target.value)}
                  aria-label={t.collectionLabel}
                  className="w-full min-h-[40px] px-3 rounded-xl th-input border border-transparent text-[14px] focus:outline-none"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.icon || '📁'} {getFolderPathLabel(folders, f.id)}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center justify-between gap-2 px-0.5">
                <button
                  type="button"
                  onClick={handleToggleAll}
                  className="text-[12.5px] font-semibold th-accent-text cursor-pointer hover:underline"
                >
                  {allSelected ? t.playlistDeselectAll : t.playlistSelectAll}
                </button>
                <span className="text-[12.5px] font-semibold th-muted tabular-nums font-mono-ltr">
                  {t.playlistCountLabel(selectedIds.size, items.length)}
                </span>
              </div>
            </div>

            <div className="mt-2 flex-1 min-h-0 overflow-y-auto space-y-1.5 pe-0.5">
              {items.map((item) => {
                const checked = selectedIds.has(item.videoId);
                const alreadySaved = existingUrlSet.has(normalizeUrl(item.url));
                return (
                  <button
                    key={item.videoId}
                    type="button"
                    onClick={() => toggleItem(item.videoId)}
                    aria-pressed={checked}
                    className={`w-full p-2 rounded-xl flex items-center gap-2.5 text-start transition-colors cursor-pointer border ${
                      checked
                        ? 'border-[var(--th-accent)] th-accent-soft'
                        : 'border-transparent th-pill'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                        checked
                          ? 'th-accent-bg border-transparent'
                          : 'border-neutral-400/50 bg-transparent'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>

                    <div className="relative w-16 aspect-video rounded-lg overflow-hidden bg-neutral-200 shrink-0">
                      <img
                        src={item.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {item.duration && (
                        <span className="absolute bottom-0.5 right-0.5 px-1 py-0.5 rounded bg-black/80 text-white text-[9.5px] font-mono-ltr leading-none">
                          {item.duration}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-semibold th-text line-clamp-2 leading-snug">
                        {item.title}
                      </div>
                      {alreadySaved && (
                        <span className="inline-block mt-0.5 text-[10.5px] font-semibold th-accent-text">
                          {t.playlistAlreadySaved}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedIds.size === 0 && items.length > 0 && (
              <p className="mt-2 text-center text-[12.5px] font-medium th-muted shrink-0">
                {t.playlistSyncNoNewToast}
              </p>
            )}

            <div className="flex items-center gap-2 pt-3 mt-2 border-t th-border shrink-0">
              <button
                type="button"
                disabled={importing || selectedIds.size === 0}
                onClick={() => void handleImportClick()}
                className="flex-1 min-h-[44px] px-4 rounded-full th-cta disabled:opacity-60 text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {importing && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>{t.playlistImportSelectedBtn(selectedIds.size)}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-full th-pill text-[14px] font-medium cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
