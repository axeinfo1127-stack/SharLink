import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Film,
  Headphones,
  Heart,
  ImagePlus,
  ListVideo,
  Loader2,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  compressImageFile,
  extractDomain,
  extractVideoThumbnailFromFile,
  fetchLinkPreview,
  findDuplicateLinkInDB,
  formatFileSize,
  getFolderPathLabel,
  isLocalMediaUrl,
  pickNativeLocalMedia,
  saveLocalMediaBlob,
} from '../lib/db';
import { useI18n } from '../lib/i18n';
import { isYouTubePlaylistUrl } from '../lib/youtubePlaylist';
import type { Folder, LinkItem } from '../types';

interface LinkModalProps {
  isOpen: boolean;
  editingLink: LinkItem | null;
  folders: Folder[];
  availableTags?: string[];
  defaultFolderId: string;
  onClose: () => void;
  onSwitchToExisting?: (existingLink: LinkItem) => void;
  onDelete?: (link: LinkItem) => void;
  onOpenPlaylistImport?: (url: string) => void;
  onSave: (data: {
    id?: string;
    url: string;
    title: string;
    folderId: string;
    note: string;
    img: string;
    mediaType?: 'video' | 'audio';
    mediaMime?: string;
    mediaSize?: number;
    mediaFileName?: string;
    mediaStorage?: 'idb' | 'android';
    favorite?: boolean;
    tags?: string[];
  }) => Promise<void>;
}

interface LocalMediaState {
  mediaType: 'video' | 'audio';
  fileName: string;
  mimeType: string;
  size: number;
  storage: 'idb' | 'android';
  uri: string;
  pendingFile?: File;
}

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

export function LinkModal({
  isOpen,
  editingLink,
  folders,
  availableTags = [],
  defaultFolderId,
  onClose,
  onSwitchToExisting,
  onDelete,
  onOpenPlaylistImport,
  onSave,
}: LinkModalProps) {
  const { t } = useI18n();
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState('gen');
  const [note, setNote] = useState('');
  const [img, setImg] = useState('');
  const [imgError, setImgError] = useState('');
  const [fetchingPreview, setFetchingPreview] = useState(false);
  const [duplicateLink, setDuplicateLink] = useState<LinkItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [localMedia, setLocalMedia] = useState<LocalMediaState | null>(null);
  const [pickingMedia, setPickingMedia] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  const hasNativeMediaPicker =
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.pickLocalMedia === 'function';

  useEffect(() => {
    if (!isOpen) return;
    setImgError('');
    setMediaError('');
    setPickingMedia(false);
    setFetchingPreview(false);
    setDuplicateLink(null);
    if (editingLink) {
      setUrl(editingLink.url);
      setTitle(editingLink.title);
      setFolderId(editingLink.folderId);
      setNote(editingLink.note || '');
      setImg(editingLink.img || '');
      setFavorite(Boolean(editingLink.favorite));
      setTags(Array.isArray(editingLink.tags) ? [...editingLink.tags] : []);
      setTagInput('');
      if (isLocalMediaUrl(editingLink.url) || editingLink.mediaType) {
        const inferredType: 'video' | 'audio' =
          editingLink.mediaType === 'audio' ||
          editingLink.mediaMime?.toLowerCase().startsWith('audio/')
            ? 'audio'
            : 'video';
        setLocalMedia({
          mediaType: inferredType,
          fileName: editingLink.mediaFileName || editingLink.title,
          mimeType:
            editingLink.mediaMime || (inferredType === 'audio' ? 'audio/*' : 'video/*'),
          size: editingLink.mediaSize || 0,
          storage:
            editingLink.mediaStorage ||
            (editingLink.url.toLowerCase().startsWith('content://') ? 'android' : 'idb'),
          uri: editingLink.url,
        });
      } else {
        setLocalMedia(null);
      }
    } else {
      setUrl('');
      setTitle('');
      const fallbackId =
        defaultFolderId !== 'all' &&
        defaultFolderId !== 'favorites' &&
        folders.some((f) => f.id === defaultFolderId)
          ? defaultFolderId
          : folders[0]?.id || 'gen';
      setFolderId(fallbackId);
      setNote('');
      setImg('');
      setLocalMedia(null);
      setFavorite(defaultFolderId === 'favorites');
      setTags([]);
      setTagInput('');
    }
  }, [isOpen, editingLink, defaultFolderId, folders]);

  useEffect(() => {
    if (!isOpen || localMedia) {
      setDuplicateLink(null);
      return;
    }
    const trimmed = url.trim();
    if (!trimmed) {
      setDuplicateLink(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const match = await findDuplicateLinkInDB(trimmed, editingLink?.id);
        if (!cancelled) {
          setDuplicateLink(match);
        }
      } catch {
        // Ignore transient lookup failures while typing
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [url, isOpen, editingLink?.id, localMedia]);

  if (!isOpen) return null;

  const handleUrlBlur = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    if (!title.trim()) {
      const domain = extractDomain(trimmed);
      if (domain && domain !== trimmed) {
        setTitle(domain);
      }
    }
    try {
      const match = await findDuplicateLinkInDB(trimmed, editingLink?.id);
      setDuplicateLink(match);
    } catch {
      // Ignore transient lookup failures
    }

    if (!img) {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          setFetchingPreview(true);
          const preview = await fetchLinkPreview(trimmed);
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
        }
      } catch {
        // Ignore invalid URL preview fetch
      } finally {
        setFetchingPreview(false);
      }
    }
  };

  const handleManualFetchPreview = async () => {
    const trimmed = url.trim();
    if (!trimmed || fetchingPreview) return;
    setImgError('');
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setImgError(t.urlMustStartHttps);
        return;
      }
      setFetchingPreview(true);
      const preview = await fetchLinkPreview(trimmed);
      if (preview.thumbnailDataUrl) {
        setImg(preview.thumbnailDataUrl);
      } else {
        setImgError(t.noThumbnailFound);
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
    } catch {
      setImgError(t.invalidUrlFormat);
    } finally {
      setFetchingPreview(false);
    }
  };

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImgError('');
    try {
      const compressed = await compressImageFile(file);
      setImg(compressed);
    } catch (err) {
      setImgError(err instanceof Error ? err.message : t.imageProcessError);
    }
  };

  const handlePickLocalMedia = async (kind: 'video' | 'audio') => {
    setMediaError('');
    setImgError('');
    if (hasNativeMediaPicker) {
      setPickingMedia(true);
      try {
        const res = await pickNativeLocalMedia(kind);
        if (!res || res.cancelled || !res.uri) return;
        const resolvedType: 'video' | 'audio' = res.mediaType === 'audio' ? 'audio' : kind;
        const fileName = res.fileName || (resolvedType === 'audio' ? 'audio' : 'video');
        setLocalMedia({
          mediaType: resolvedType,
          fileName,
          mimeType: res.mimeType || (resolvedType === 'audio' ? 'audio/*' : 'video/*'),
          size: typeof res.size === 'number' ? res.size : 0,
          storage: 'android',
          uri: res.uri,
        });
        setUrl(res.uri);
        setDuplicateLink(null);
        setTitle((curr) => curr.trim() || stripFileExtension(fileName) || fileName);
        if (res.thumbnailDataUrl) {
          setImg(res.thumbnailDataUrl);
        }
      } catch {
        setMediaError(t.localMediaMissingError);
      } finally {
        setPickingMedia(false);
      }
      return;
    }

    if (kind === 'video') {
      videoInputRef.current?.click();
    } else {
      audioInputRef.current?.click();
    }
  };

  const handleWebLocalFileChange = async (
    e: ChangeEvent<HTMLInputElement>,
    kind: 'video' | 'audio'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError('');
    setImgError('');
    setPickingMedia(true);
    try {
      const resolvedType: 'video' | 'audio' =
        file.type.toLowerCase().startsWith('audio/') ? 'audio' : kind;
      const tempId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const localUri = `local-media://${tempId}`;
      setLocalMedia({
        mediaType: resolvedType,
        fileName: file.name,
        mimeType: file.type || (resolvedType === 'audio' ? 'audio/mpeg' : 'video/mp4'),
        size: file.size,
        storage: 'idb',
        uri: localUri,
        pendingFile: file,
      });
      setUrl(localUri);
      setDuplicateLink(null);
      setTitle((curr) => curr.trim() || stripFileExtension(file.name) || file.name);
      if (resolvedType === 'video') {
        const thumb = await extractVideoThumbnailFromFile(file);
        if (thumb) setImg(thumb);
      }
    } catch {
      setMediaError(t.localMediaMissingError);
    } finally {
      setPickingMedia(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || pickingMedia) return;
    if (localMedia) {
      if (!title.trim()) return;
      setSaving(true);
      setMediaError('');
      try {
        if (localMedia.storage === 'idb' && localMedia.pendingFile) {
          const mediaId = localMedia.uri.slice('local-media://'.length);
          await saveLocalMediaBlob({
            id: mediaId,
            blob: localMedia.pendingFile,
            mimeType: localMedia.mimeType,
            fileName: localMedia.fileName,
            size: localMedia.size,
            mediaType: localMedia.mediaType,
            ts: Date.now(),
          });
        }
        await onSave({
          id: editingLink?.id,
          url: localMedia.uri,
          title: title.trim(),
          folderId,
          note: note.trim(),
          img,
          mediaType: localMedia.mediaType,
          mediaMime: localMedia.mimeType,
          mediaSize: localMedia.size,
          mediaFileName: localMedia.fileName,
          mediaStorage: localMedia.storage,
          favorite,
          tags,
        });
        onClose();
      } catch {
        setMediaError(t.localMediaSaveError);
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!url.trim() || !title.trim()) return;
    setSaving(true);
    try {
      const existingMatch = await findDuplicateLinkInDB(url.trim(), editingLink?.id);
      if (existingMatch) {
        setDuplicateLink(existingMatch);
        return;
      }
      await onSave({
        id: editingLink?.id,
        url: url.trim(),
        title: title.trim(),
        folderId,
        note: note.trim(),
        img,
        favorite,
        tags,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const duplicateFolderName = duplicateLink
    ? folders.find((f) => f.id === duplicateLink.folderId)?.name || t.generalFallback
    : '';

  return (
    <div
      className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-modal-title"
    >
      <div className="w-full sm:max-w-lg th-sheet rounded-3xl sm:rounded-2xl p-5 max-h-[86vh] overflow-y-auto shadow-2xl">
        <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h2 id="link-modal-title" className="text-[18px] font-bold th-text">
            {editingLink ? t.editLinkTitle : t.newLinkTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => void handleWebLocalFileChange(e, 'video')}
            className="sr-only"
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            onChange={(e) => void handleWebLocalFileChange(e, 'audio')}
            className="sr-only"
          />

          <div>
            {localMedia ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold th-muted">
                    {localMedia.mediaType === 'audio'
                      ? t.localMediaSelectedAudio
                      : t.localMediaSelectedVideo}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalMedia(null);
                      setUrl('');
                      setMediaError('');
                    }}
                    className="text-[12px] font-semibold th-accent-text cursor-pointer hover:underline"
                  >
                    {t.localMediaSwitchToUrl}
                  </button>
                </div>

                <div className="rounded-2xl th-pill border th-border p-3 flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
                    {localMedia.mediaType === 'audio' ? (
                      <Headphones className="w-5 h-5" />
                    ) : (
                      <Film className="w-5 h-5" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13.5px] font-semibold th-text truncate font-mono-ltr">
                      {localMedia.fileName}
                    </p>
                    <p className="text-[11.5px] th-muted mt-0.5 flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 font-semibold leading-none">
                        {t.offlineBadge}
                      </span>
                      {localMedia.size > 0 && (
                        <span className="font-mono-ltr tabular-nums">
                          {formatFileSize(localMedia.size)}
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={pickingMedia}
                    onClick={() => void handlePickLocalMedia(localMedia.mediaType)}
                    className="min-h-[34px] px-3 rounded-xl th-surface border th-border text-[12px] font-semibold th-text cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {t.localMediaChangeFile}
                  </button>
                </div>

                <p className="text-[11.5px] th-muted leading-relaxed">
                  {localMedia.storage === 'android'
                    ? t.localMediaAndroidNote
                    : t.localMediaWebNote}
                </p>
              </div>
            ) : (
              <>
                <label
                  htmlFor="link-url"
                  className="block text-[13px] font-semibold th-muted mb-1.5"
                >
                  {t.urlLabel}
                </label>
                <input
                  id="link-url"
                  type="url"
                  dir="ltr"
                  required
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (duplicateLink) setDuplicateLink(null);
                  }}
                  onBlur={() => void handleUrlBlur()}
                  placeholder="https://example.com"
                  aria-invalid={Boolean(duplicateLink)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl th-input border text-[14px] font-mono-ltr focus:outline-none transition-colors ${
                    duplicateLink
                      ? 'border-amber-500 focus:border-amber-600'
                      : 'border-transparent'
                  }`}
                />

                {onOpenPlaylistImport && !editingLink && isYouTubePlaylistUrl(url) && (
                  <div className="mt-2.5 p-3 rounded-xl th-accent-soft border border-[var(--th-accent)] flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <ListVideo className="w-4 h-4 th-accent-text shrink-0" />
                      <span className="text-[12.5px] font-semibold th-text truncate">
                        {t.playlistDetectedHint}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targetUrl = url.trim();
                        onClose();
                        onOpenPlaylistImport(targetUrl);
                      }}
                      className="min-h-[34px] px-3 rounded-lg th-cta text-[12px] font-semibold shrink-0 cursor-pointer"
                    >
                      {t.playlistFetchBtn}
                    </button>
                  </div>
                )}

                <div className="mt-2.5">
                  <div className="text-[12px] font-medium th-muted mb-1.5">
                    {t.localMediaPickHint}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={pickingMedia}
                      onClick={() => void handlePickLocalMedia('video')}
                      className="min-h-[40px] px-3 rounded-xl th-pill border border-dashed th-border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {pickingMedia ? (
                        <Loader2 className="w-4 h-4 animate-spin th-accent-text shrink-0" />
                      ) : (
                        <Film className="w-4 h-4 th-accent-text shrink-0" />
                      )}
                      <span className="truncate">{t.localMediaVideoBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={pickingMedia}
                      onClick={() => void handlePickLocalMedia('audio')}
                      className="min-h-[40px] px-3 rounded-xl th-pill border border-dashed th-border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {pickingMedia ? (
                        <Loader2 className="w-4 h-4 animate-spin th-accent-text shrink-0" />
                      ) : (
                        <Headphones className="w-4 h-4 th-accent-text shrink-0" />
                      )}
                      <span className="truncate">{t.localMediaAudioBtn}</span>
                    </button>
                  </div>
                  {onOpenPlaylistImport && !editingLink && !isYouTubePlaylistUrl(url) && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetUrl = url.trim();
                        onClose();
                        onOpenPlaylistImport(targetUrl);
                      }}
                      className="mt-2 w-full min-h-[38px] px-3 rounded-xl th-pill border border-dashed th-border text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <ListVideo className="w-4 h-4 th-accent-text shrink-0" />
                      <span>{t.playlistImportBtn}</span>
                    </button>
                  )}
                </div>

                {duplicateLink && (
                  <div
                    role="alert"
                    className="mt-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs leading-relaxed flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-amber-800 mb-0.5">
                        {t.duplicateAlertTitle}
                      </p>
                      <p className="text-amber-700 truncate">
                        «{duplicateLink.title}» · {duplicateFolderName}
                      </p>
                      {onSwitchToExisting && (
                        <button
                          type="button"
                          onClick={() => onSwitchToExisting(duplicateLink)}
                          className="mt-2 inline-flex items-center px-3 py-1.5 rounded-full bg-amber-200 hover:bg-amber-300 text-amber-950 font-semibold transition-colors cursor-pointer"
                        >
                          {t.editExistingLink}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {pickingMedia && (
              <div className="mt-2 flex items-center gap-2 text-xs th-muted">
                <Loader2 className="w-3.5 h-3.5 animate-spin th-accent-text" />
                <span>{t.localMediaLoadingFile}</span>
              </div>
            )}
            {mediaError && <p className="text-xs text-rose-600 mt-1.5">{mediaError}</p>}
          </div>

          <div>
            <label htmlFor="link-title" className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.titleLabel}
            </label>
            <input
              id="link-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.titlePlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl th-input border border-transparent text-[15px] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="link-folder" className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.collectionLabel}
            </label>
            <select
              id="link-folder"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl th-input border border-transparent text-[15px] focus:outline-none"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.icon || '📁'} {getFolderPathLabel(folders, f.id)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setFavorite((prev) => !prev)}
            aria-pressed={favorite}
            className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-[14px] font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
              favorite
                ? 'bg-rose-500/12 border-rose-400/60 text-rose-600'
                : 'th-pill border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Heart
                className={`w-[18px] h-[18px] shrink-0 ${
                  favorite ? 'text-rose-500 fill-rose-500' : 'th-muted'
                }`}
              />
              <span>{t.favoriteSaveToggle}</span>
            </span>
            <span className="text-[12px] font-bold">
              {favorite ? '✓' : '+'}
            </span>
          </button>

          <div>
            <label htmlFor="link-note" className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.noteLabel}
            </label>
            <textarea
              id="link-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notePlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl th-input border border-transparent text-[14px] focus:outline-none resize-none"
            />
          </div>

          <div>
            <label htmlFor="link-tags" className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.tagsLabel}
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Tag className="w-4 h-4 th-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  id="link-tags"
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      const cleaned = tagInput.replace(/,/g, '').trim();
                      if (cleaned && !tags.includes(cleaned)) {
                        setTags((prev) => [...prev, cleaned]);
                      }
                      setTagInput('');
                    }
                  }}
                  placeholder={t.tagsPlaceholder}
                  className="w-full min-h-[40px] ps-9 pe-3 py-2 rounded-xl th-input border border-transparent text-[13.5px] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const cleaned = tagInput.replace(/,/g, '').trim();
                  if (cleaned && !tags.includes(cleaned)) {
                    setTags((prev) => [...prev, cleaned]);
                  }
                  setTagInput('');
                }}
                disabled={!tagInput.trim()}
                className="min-h-[40px] px-3.5 rounded-xl th-pill disabled:opacity-45 text-[13px] font-semibold cursor-pointer shrink-0 transition-colors"
              >
                {t.addTagBtn}
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full th-accent-soft text-[12px] font-semibold"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((item) => item !== tag))}
                      aria-label={t.removeTagAria(tag)}
                      className="w-4 h-4 rounded-full hover:bg-black/15 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {availableTags.filter((sug) => !tags.includes(sug)).length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pt-2 pb-0.5">
                {availableTags
                  .filter((sug) => !tags.includes(sug))
                  .slice(0, 10)
                  .map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setTags((prev) => [...prev, sug])}
                      className="px-2.5 py-1 rounded-full th-pill text-[11.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
                    >
                      + #{sug}
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div>
            <span className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.thumbnailLabel}
            </span>
            <div className="flex items-center gap-2">
              <label className="flex-1 min-h-[44px] px-3 py-2.5 rounded-xl th-pill border border-dashed th-border text-sm font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors">
                <ImagePlus className="w-4 h-4 th-accent-text shrink-0" />
                <span>{img ? t.changeImage : t.imageFromDevice}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="sr-only"
                />
              </label>
              {!localMedia && (
                <button
                  type="button"
                  disabled={!url.trim() || fetchingPreview}
                  onClick={() => void handleManualFetchPreview()}
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl th-pill disabled:opacity-50 text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                >
                  {fetchingPreview ? (
                    <Loader2 className="w-4 h-4 animate-spin th-accent-text" />
                  ) : (
                    <RefreshCw className="w-4 h-4 th-accent-text" />
                  )}
                  <span>{t.fetchBtn}</span>
                </button>
              )}
            </div>
            {fetchingPreview && !img && (
              <div className="mt-2.5 flex items-center gap-2 text-xs th-muted">
                <Loader2 className="w-3.5 h-3.5 animate-spin th-accent-text" />
                <span>{t.fetchingPreviewMsg}</span>
              </div>
            )}
            {imgError && <p className="text-xs text-rose-600 mt-1.5">{imgError}</p>}
            {img && (
              <div className="mt-3 relative rounded-xl overflow-hidden border th-border bg-neutral-100">
                <img
                  src={img}
                  alt={t.imagePreviewAlt}
                  className="w-full max-h-40 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImg('')}
                  aria-label={t.removeImageAria}
                  className="absolute top-2 left-2 w-9 h-9 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] px-5 py-2.5 rounded-full th-cta disabled:opacity-60 text-[15px] font-semibold transition-colors cursor-pointer"
            >
              {saving ? t.saving : editingLink ? t.saveChangesBtn : t.saveLinkBtn}
            </button>
            {editingLink && onDelete && (
              <button
                type="button"
                onClick={() => {
                  const target = editingLink;
                  onClose();
                  onDelete(target);
                }}
                aria-label={t.deleteLink}
                className="min-h-[46px] px-4 py-2.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 text-[15px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.delete}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 py-2.5 rounded-full th-pill text-[15px] font-medium transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
