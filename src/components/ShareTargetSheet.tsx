import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Headphones,
  Heart,
  ImagePlus,
  ListVideo,
  Loader2,
  Lock,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  compressImageDataUrl,
  compressImageFile,
  extractDomain,
  fetchLinkPreview,
  findDuplicateLinkInDB,
  formatFileSize,
  getFolderBreadcrumb,
  isLocalMediaUrl,
  stripTrackingParams,
} from '../lib/db';
import { useI18n, WesternDigits } from '../lib/i18n';
import { usePreferences } from '../lib/preferences';
import { parseSharedPayload, suggestFolderId } from '../lib/shareParser';
import {
  estimateDataUrlBytes,
  formatCompactKB,
  isDirectImageUrl,
  isLocalImageUrl,
  isPhonePath,
} from '../lib/imageThumb';
import { isYouTubePlaylistUrl } from '../lib/youtubePlaylist';
import type { Folder, LinkItem } from '../types';

export interface SharePayload {
  title?: string;
  text?: string;
  url?: string;
  imageDataUrl?: string;
  localImageUri?: string;
  mediaType?: 'video' | 'audio';
  mediaMime?: string;
  mediaSize?: number;
  mediaFileName?: string;
  multiItems?: SharePayload[];
}

interface ShareTargetSheetProps {
  isOpen: boolean;
  initialPayload: SharePayload | null;
  folders: Folder[];
  linkCountsByFolder: Record<string, number>;
  folderThumbnails: Record<string, string>;
  totalLinksCount: number;
  onClose: () => void;
  onCreateFolder: () => void;
  onSwitchToExisting: (existingLink: LinkItem) => void;
  onImportPlaylist?: (url: string) => void;
  onSaveToFolder: (data: {
    url: string;
    title: string;
    folderId: string;
    note: string;
    img: string;
    favorite?: boolean;
    localImageUri?: string;
    mediaType?: 'video' | 'audio';
    mediaMime?: string;
    mediaSize?: number;
    mediaFileName?: string;
  }) => Promise<void>;
  onSaveMultipleToFolder?: (
    items: Array<{
      url: string;
      title: string;
      note: string;
      img: string;
      favorite?: boolean;
      localImageUri?: string;
      mediaType?: 'video' | 'audio';
      mediaMime?: string;
      mediaSize?: number;
      mediaFileName?: string;
    }>,
    folderId: string,
    onProgress: (done: number, total: number) => void
  ) => Promise<void>;
}

export function ShareTargetSheet({
  isOpen,
  initialPayload,
  folders,
  linkCountsByFolder,
  folderThumbnails,
  totalLinksCount,
  onClose,
  onCreateFolder,
  onSwitchToExisting,
  onImportPlaylist,
  onSaveToFolder,
  onSaveMultipleToFolder,
}: ShareTargetSheetProps) {
  const { t, dir, isRTL } = useI18n();
  const { prefs } = usePreferences();
  const [rawPaste, setRawPaste] = useState('');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [img, setImg] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [fetchingPreview, setFetchingPreview] = useState(false);
  const [duplicateLink, setDuplicateLink] = useState<LinkItem | null>(null);
  const [savingFolderId, setSavingFolderId] = useState<string | null>(null);
  const [multiProgress, setMultiProgress] = useState<{ done: number; total: number } | null>(null);
  const [validationError, setValidationError] = useState('');
  const [clipboardError, setClipboardError] = useState('');
  const [page, setPage] = useState(0);
  const [favorite, setFavorite] = useState(false);
  const multiItems = initialPayload?.multiItems && initialPayload.multiItems.length > 0
    ? initialPayload.multiItems
    : null;

  useEffect(() => {
    if (!isOpen) return;
    setValidationError('');
    setClipboardError('');
    setDuplicateLink(null);
    setSavingFolderId(null);
    setMultiProgress(null);
    setFetchingPreview(false);
    setPage(0);
    setFavorite(false);

    if (initialPayload) {
      const isSharedLocalMedia = Boolean(
        initialPayload.mediaType && initialPayload.url && isLocalMediaUrl(initialPayload.url)
      );
      if (initialPayload.multiItems && initialPayload.multiItems.length > 0) {
        setUrl('');
        setTitle('');
        setNote(initialPayload.text || '');
        setShowEditor(false);
        setRawPaste('');
        setImg('');
        return;
      }
      if (isSharedLocalMedia && initialPayload.url) {
        setUrl(initialPayload.url);
        setTitle(
          initialPayload.title || initialPayload.mediaFileName || ''
        );
        setNote(initialPayload.text || '');
        setShowEditor(false);
        setRawPaste(initialPayload.title || initialPayload.mediaFileName || '');
      } else {
        const parsed = parseSharedPayload(initialPayload);
        setUrl(stripTrackingParams(parsed.url));
        setTitle(parsed.title);
        setNote(parsed.note);
        setShowEditor(false);
        setRawPaste(
          [initialPayload.title, initialPayload.text, initialPayload.url]
            .filter(Boolean)
            .join('\n')
        );
      }
      if (initialPayload.imageDataUrl) {
        void compressImageDataUrl(initialPayload.imageDataUrl).then((compressed) => {
          if (compressed) setImg(compressed);
        });
      } else {
        setImg('');
      }
    } else {
      setRawPaste('');
      setUrl('');
      setTitle('');
      setNote('');
      setImg('');
      setShowEditor(true);
    }
  }, [isOpen, initialPayload]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = url.trim();
    if (!trimmed) {
      setDuplicateLink(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const match = await findDuplicateLinkInDB(trimmed);
        if (!cancelled) setDuplicateLink(match);
      } catch {
        // Ignore transient lookup errors
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [url, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = url.trim();
    if (!trimmed) return;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return;
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') return;
    if (initialPayload?.imageDataUrl) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setFetchingPreview(true);
      try {
        const preview = await fetchLinkPreview(trimmed);
        if (cancelled) return;
        if (preview.thumbnailDataUrl) {
          setImg((curr) => curr || preview.thumbnailDataUrl);
        }
        if (preview.title) {
          setTitle((curr) => {
            const domain = extractDomain(trimmed);
            if (!curr.trim() || curr.trim() === domain) {
              return preview.title;
            }
            return curr;
          });
        }
      } finally {
        if (!cancelled) setFetchingPreview(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [url, isOpen, initialPayload?.imageDataUrl]);

  const suggestedFolderId = useMemo(() => {
    if (!url && !title) return null;
    return suggestFolderId(title, url, folders);
  }, [title, url, folders]);

  const orderedFolders = useMemo(() => {
    return suggestedFolderId
      ? [
          ...folders.filter((f) => f.id === suggestedFolderId),
          ...folders.filter((f) => f.id !== suggestedFolderId),
        ]
      : folders;
  }, [folders, suggestedFolderId]);

  const pageSize =
    prefs.pageSize === 0 ? Math.max(1, orderedFolders.length) : prefs.pageSize;
  const totalPages = Math.max(1, Math.ceil(orderedFolders.length / pageSize));

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  if (!isOpen) return null;

  const applyRawText = (value: string) => {
    setRawPaste(value);
    setValidationError('');
    const parsed = parseSharedPayload({ text: value });
    if (parsed.url) setUrl(parsed.url);
    if (parsed.title) setTitle(parsed.title);
    if (parsed.note) setNote(parsed.note);
  };

  const handlePasteClipboard = async () => {
    setClipboardError('');
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardError(t.clipboardEmpty);
        return;
      }
      applyRawText(text);
    } catch {
      setClipboardError(t.clipboardError);
    }
  };

  const handleManualImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setImg(compressed);
    } catch {
      // Ignore invalid image file
    }
  };

  const handleQuickSave = async (folderId: string) => {
    if (multiItems && multiItems.length > 0 && onSaveMultipleToFolder) {
      setValidationError('');
      setSavingFolderId(folderId);
      setMultiProgress({ done: 0, total: multiItems.length });
      try {
        const baseTs = Date.now();
        const prepared = multiItems.map((item, idx) => {
          const isMedia = Boolean(item.mediaType && item.url && isLocalMediaUrl(item.url));
          const finalUrl = isMedia
            ? item.url!
            : `local-image://${baseTs}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
          const finalTitle =
            item.title?.trim() ||
            (isMedia ? item.mediaFileName || t.offlineBadge : t.sharedImageAlt);
          return {
            url: finalUrl,
            title: finalTitle,
            note: item.text?.trim() || '',
            img: item.imageDataUrl || '',
            favorite,
            localImageUri: !isMedia ? item.localImageUri : undefined,
            ...(isMedia
              ? {
                  mediaType: item.mediaType,
                  mediaMime: item.mediaMime,
                  mediaSize: item.mediaSize,
                  mediaFileName: item.mediaFileName,
                }
              : {}),
          };
        });
        await onSaveMultipleToFolder(prepared, folderId, (done, total) => {
          setMultiProgress({ done, total });
        });
        onClose();
      } finally {
        setSavingFolderId(null);
        setMultiProgress(null);
      }
      return;
    }

    const rawCleanUrl = stripTrackingParams(url.trim());
    const isSharedLocalMedia = Boolean(initialPayload?.mediaType && isLocalMediaUrl(rawCleanUrl));
    const isPhoneOnly = !isSharedLocalMedia && isPhonePath(rawCleanUrl);
    const effectiveInputUrl = isPhoneOnly ? '' : rawCleanUrl;
    const hasOfflineImage = !isSharedLocalMedia && Boolean(img) && !effectiveInputUrl;
    const cleanUrl = hasOfflineImage
      ? `local-image://${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      : effectiveInputUrl;
    const cleanTitle =
      title.trim() ||
      (isSharedLocalMedia
        ? initialPayload?.mediaFileName || t.offlineBadge
        : hasOfflineImage
          ? t.sharedImageAlt
          : extractDomain(cleanUrl));
    if (!cleanUrl) {
      setShowEditor(true);
      setValidationError(t.enterValidUrlError);
      return;
    }
    if (!isLocalImageUrl(cleanUrl) && !isLocalMediaUrl(cleanUrl)) {
      try {
        new URL(cleanUrl);
      } catch {
        setShowEditor(true);
        setValidationError(t.invalidShareUrlError);
        return;
      }
    }

    setValidationError('');
    setSavingFolderId(folderId);
    try {
      const existing = await findDuplicateLinkInDB(cleanUrl);
      if (existing) {
        setDuplicateLink(existing);
        return;
      }
      await onSaveToFolder({
        url: cleanUrl,
        title: cleanTitle,
        folderId,
        note: note.trim(),
        img,
        favorite,
        localImageUri: hasOfflineImage ? initialPayload?.localImageUri : undefined,
        ...(isSharedLocalMedia
          ? {
              mediaType: initialPayload?.mediaType,
              mediaMime: initialPayload?.mediaMime,
              mediaSize: initialPayload?.mediaSize,
              mediaFileName: initialPayload?.mediaFileName,
            }
          : {}),
      });
      onClose();
    } finally {
      setSavingFolderId(null);
    }
  };

  const duplicateFolderName = duplicateLink
    ? folders.find((f) => f.id === duplicateLink.folderId)?.name || t.generalFallback
    : '';

  const genFolderId = folders.some((f) => f.id === 'gen')
    ? 'gen'
    : folders[0]?.id || 'gen';

  const start = page * pageSize;
  const pageFolders = orderedFolders.slice(start, start + pageSize);
  const textAlign = isRTL ? 'text-right' : 'text-left';
  const rowDir = prefs.imageAlign === 'right' ? 'rtl' : 'ltr';
  const rowTextAlign = prefs.textAlign === 'right' ? 'text-right' : 'text-left';
  const metaJustify =
    (prefs.textAlign === 'right') === isRTL ? 'justify-start' : 'justify-end';
  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;

  return (
    <div
      className="fixed inset-0 z-50 th-overlay flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-sheet-title"
    >
      <div className="w-full sm:max-w-[460px] th-sheet rounded-t-[28px] sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Grab handle */}
        <div className="pt-2.5 pb-1 shrink-0 flex justify-center sm:hidden">
          <div className="w-10 h-1 rounded-full bg-neutral-300/80" />
        </div>

        {/* Top "Saved" Row */}
        <div className="px-4 pt-2 pb-3 border-b th-border shrink-0 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={Boolean(duplicateLink) || savingFolderId !== null}
            onClick={() => void handleQuickSave(genFolderId)}
            className={`flex-1 min-w-0 flex items-center gap-3 ${textAlign} cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed rounded-xl p-1 -m-1 th-sheet-item transition-colors`}
          >
            <span className="w-9 h-9 rounded-full th-pill flex items-center justify-center shrink-0">
              <Bookmark className="w-[18px] h-[18px] fill-current th-accent-text" />
            </span>
            <div className="min-w-0 flex-1">
              <div id="share-sheet-title" className="text-[15.5px] font-bold th-text leading-tight">
                {t.savedTitle}
              </div>
              <div className="flex items-center gap-1 text-[12px] th-muted mt-0.5 tabular-nums">
                <Lock className="w-3 h-3 shrink-0" />
                <span>{t.privateToYou}</span>
                <span aria-hidden="true">·</span>
                <span><WesternDigits text={t.linksCount(totalLinksCount)} /></span>
              </div>
            </div>
            <NextIcon className="w-4 h-4 th-muted shrink-0" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1">
          {/* Incoming link preview / editor */}
          <div className="px-4 py-3 border-b th-border space-y-2.5">
            {multiItems && multiItems.length > 0 && (
              <div className="p-3 rounded-2xl th-pill space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14px] font-bold th-text">
                    <WesternDigits
                      text={
                        multiProgress
                          ? t.savingFilesProgress(multiProgress.done, multiProgress.total)
                          : t.multiFilesReady(multiItems.length)
                      }
                    />
                  </p>
                  {multiProgress && <Loader2 className="w-4 h-4 animate-spin th-accent-text shrink-0" />}
                </div>
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {multiItems.slice(0, 8).map((mi, idx) => (
                    <div
                      key={idx}
                      className="w-12 h-12 rounded-xl overflow-hidden bg-black/10 shrink-0 flex items-center justify-center"
                    >
                      {mi.imageDataUrl ? (
                        <img src={mi.imageDataUrl} alt="" className="w-full h-full object-cover" />
                      ) : mi.mediaType === 'audio' ? (
                        <Headphones className="w-5 h-5 th-accent-text" />
                      ) : (
                        <Play className="w-5 h-5 th-accent-text fill-current" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {!multiItems && (url || img || fetchingPreview) && !showEditor && (
              <div dir={rowDir} className="flex items-center gap-3 p-2.5 rounded-2xl th-pill">
                {fetchingPreview && !img ? (
                  <div className="w-16 h-12 rounded-xl bg-black/10 flex items-center justify-center shrink-0">
                    <Loader2 className="w-4 h-4 animate-spin th-accent-text" />
                  </div>
                ) : img ? (
                  <img
                    src={img}
                    alt={title || t.sharedImageAlt}
                    className="w-16 h-12 rounded-xl object-cover bg-neutral-200 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
                    {initialPayload?.mediaType === 'audio' ? (
                      <Headphones className="w-5 h-5" />
                    ) : initialPayload?.mediaType === 'video' ? (
                      <Play className="w-5 h-5 fill-current ms-0.5" />
                    ) : (
                      <Bookmark className="w-5 h-5" />
                    )}
                  </div>
                )}

                <div dir={dir} className={`flex-1 min-w-0 ${rowTextAlign}`}>
                  <p className="text-[14px] font-semibold th-text truncate">
                    {title ||
                      (initialPayload?.mediaFileName
                        ? initialPayload.mediaFileName
                        : url && !isPhonePath(url)
                          ? extractDomain(url)
                          : t.sharedImageAlt)}
                  </p>
                  <p className={`font-mono-ltr text-[12px] th-muted truncate mt-0.5 ${rowTextAlign}`}>
                    {initialPayload?.mediaType ? (
                      <>
                        {t.offlineBadge}
                        {typeof initialPayload.mediaSize === 'number' && initialPayload.mediaSize > 0
                          ? ` · ${formatFileSize(initialPayload.mediaSize)}`
                          : ''}
                      </>
                    ) : url && !isPhonePath(url) ? (
                      extractDomain(url)
                    ) : (
                      t.phoneImageLabel
                    )}
                    {!initialPayload?.mediaType && img && (isDirectImageUrl(url) || Boolean(initialPayload?.imageDataUrl)) && (
                      <span> · {formatCompactKB(estimateDataUrlBytes(img))}</span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowEditor(true)}
                  aria-label={t.editLinkDataAria}
                  className="w-9 h-9 rounded-full th-icon-btn flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}

            {showEditor && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePasteClipboard()}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold th-accent-text cursor-pointer py-1"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                    <span>{t.pasteFromClipboard}</span>
                  </button>

                  {url && (
                    <button
                      type="button"
                      onClick={() => setShowEditor(false)}
                      className="text-[13px] font-medium th-muted cursor-pointer py-1"
                    >
                      {t.hideDetails}
                    </button>
                  )}
                </div>

                <textarea
                  rows={2}
                  value={rawPaste}
                  onChange={(e) => applyRawText(e.target.value)}
                  placeholder={t.rawPastePlaceholder}
                  aria-label={t.shareTextAria}
                  className="w-full px-3.5 py-2.5 rounded-xl th-input border border-transparent text-[14px] focus:outline-none resize-none"
                />
                {clipboardError && (
                  <p className="text-[13px] text-amber-700">{clipboardError}</p>
                )}

                <div className="grid grid-cols-1 gap-2">
                  <input
                    type="url"
                    dir="ltr"
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setValidationError('');
                      if (duplicateLink) setDuplicateLink(null);
                    }}
                    placeholder="https://..."
                    aria-label={t.urlLabel}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl th-input border border-transparent text-[14px] font-mono-ltr focus:outline-none"
                  />
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t.titlePlaceholder}
                    aria-label={t.titleLabel}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl th-input border border-transparent text-[14px] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex-1 min-h-[40px] px-3 rounded-xl th-pill border border-dashed th-border text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                    <ImagePlus className="w-4 h-4 th-accent-text" />
                    <span>{img ? t.changeImage : t.attachImage}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleManualImageChange}
                      className="sr-only"
                    />
                  </label>
                  {img && (
                    <button
                      type="button"
                      onClick={() => setImg('')}
                      aria-label={t.removeImageAria}
                      className="w-10 h-10 rounded-xl th-pill hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {img && (
                  <img
                    src={img}
                    alt={title || t.imagePreviewAlt}
                    className="w-full h-28 rounded-xl object-cover bg-neutral-100 border border-neutral-200"
                  />
                )}
              </div>
            )}

            {validationError && (
              <p className="text-[13px] font-medium text-rose-600">{validationError}</p>
            )}

            {onImportPlaylist && isYouTubePlaylistUrl(url) && (
              <div className="p-3 rounded-2xl th-accent-soft border border-[var(--th-accent)] flex items-start gap-2.5">
                <ListVideo className="w-5 h-5 th-accent-text shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-bold th-text leading-snug">
                    {t.playlistDetectedHint}
                  </p>
                  <p className="text-[12px] th-muted mt-0.5 leading-relaxed">
                    {t.playlistShareDetectedDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => onImportPlaylist(url.trim())}
                    className="mt-2 min-h-[36px] px-3.5 rounded-full th-cta text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ListVideo className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.playlistShareImportBtn}</span>
                  </button>
                </div>
              </div>
            )}

            {duplicateLink && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[13px] leading-relaxed flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-amber-800">{t.duplicateShortTitle}</p>
                  <p className="text-amber-700 truncate">
                    «{duplicateLink.title}» · {duplicateFolderName}
                  </p>
                  <button
                    type="button"
                    onClick={() => onSwitchToExisting(duplicateLink)}
                    className="mt-1.5 inline-flex items-center px-3 py-1 rounded-full bg-amber-200 hover:bg-amber-300 text-amber-950 font-semibold transition-colors cursor-pointer"
                  >
                    {t.editExistingLink}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* "Add to a collection" Header + Favorite toggle + Create */}
          <div className="px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
            <h3 className="text-[16px] font-bold th-text truncate">{t.addToCollectionTitle}</h3>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFavorite((v) => !v)}
                aria-pressed={favorite}
                aria-label={favorite ? t.favoriteRemoveLabel : t.favoriteAddLabel}
                className={`min-h-[34px] px-2.5 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  favorite
                    ? 'bg-rose-500/15 text-rose-600 border border-rose-400/50'
                    : 'th-pill'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 shrink-0 ${
                    favorite ? 'text-rose-500 fill-rose-500' : 'th-muted'
                  }`}
                />
                <span>{t.favoritesTitle}</span>
              </button>
              <button
                type="button"
                onClick={onCreateFolder}
                className="text-[14px] font-semibold th-accent-text cursor-pointer px-2.5 py-1 rounded-full hover:opacity-80 transition-opacity"
              >
                {t.createBtn}
              </button>
            </div>
          </div>

          {/* Collections list (strictly max 7 items per page) */}
          <div className="px-4 pb-3 space-y-1">
            {pageFolders.map((folder) => {
              const isSuggested = folder.id === suggestedFolderId;
              const count = linkCountsByFolder[folder.id] || 0;
              const thumb = folderThumbnails[folder.id];
              const isSavingThis = savingFolderId === folder.id;
              const parentChain = folder.parentId
                ? getFolderBreadcrumb(folders, folder.parentId)
                : [];
              const parentLabel = parentChain.map((f) => f.name).join(' › ');

              return (
                <button
                  key={folder.id}
                  type="button"
                  dir={rowDir}
                  disabled={Boolean(duplicateLink) || savingFolderId !== null}
                  onClick={() => void handleQuickSave(folder.id)}
                  className="w-full py-2 px-1.5 -mx-1.5 rounded-2xl th-sheet-item flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {thumb ? (
                      <div className="w-11 h-10 rounded-xl overflow-hidden bg-neutral-100 shrink-0 border th-border">
                        <img
                          src={thumb}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <span
                        className="w-11 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                        style={{
                          backgroundColor: `${folder.color}22`,
                          color: folder.color,
                        }}
                        aria-hidden="true"
                      >
                        {folder.icon || '📁'}
                      </span>
                    )}

                    <div dir={dir} className={`min-w-0 flex-1 ${rowTextAlign}`}>
                      <div className="text-[15px] font-semibold th-text truncate">
                        {folder.name}
                      </div>
                      <div
                        className={`text-[12px] th-muted flex items-center gap-1 mt-0.5 tabular-nums ${metaJustify}`}
                      >
                        <Lock className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[140px]">
                          {parentLabel || t.privateToYou}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span><WesternDigits text={count} /></span>
                        {isSuggested && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="th-accent-text font-semibold">
                              {t.suggestedLabel}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                      isSuggested ? 'th-accent-bg' : 'th-pill'
                    }`}
                  >
                    {isSavingThis ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pagination footer (max 7 collections per page) */}
        {totalPages > 1 && (
          <div className="px-4 py-2.5 border-t th-border shrink-0 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="min-h-[36px] px-3.5 rounded-full th-pill disabled:opacity-40 text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <PrevIcon className="w-4 h-4" />
              <span>{t.prev}</span>
            </button>

            <span className="text-[13px] font-medium th-muted tabular-nums">
              <WesternDigits
                text={t.paginationRange(
                  start + 1,
                  Math.min(start + pageSize, orderedFolders.length),
                  orderedFolders.length
                )}
              />
            </span>

            <button
              type="button"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="min-h-[36px] px-3.5 rounded-full th-pill disabled:opacity-40 text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <span>{t.next}</span>
              <NextIcon className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
