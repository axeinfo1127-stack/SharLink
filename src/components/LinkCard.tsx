import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type TouchEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  FolderInput,
  Headphones,
  Heart,
  Link2,
  ListChecks,
  ListPlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Play,
  QrCode,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  extractDomain,
  formatFileSize,
  getFolderPathLabel,
  isAndroidContentUri,
  isLocalMediaUrl,
  shareSavedLink,
} from '../lib/db';
import { useI18n, WesternDigits } from '../lib/i18n';
import { THUMB_SIZE_CLASSES, usePreferences } from '../lib/preferences';
import { isDirectImageUrl, isLocalImageUrl, isPhonePath } from '../lib/imageThumb';
import {
  canUseInternalPlayer,
  detectVideoUrl,
  isSocialPlatformVideo,
  tryOpenInOriginalApp,
} from '../lib/video';
import type { Folder, LinkItem } from '../types';

interface LinkCardProps {
  link: LinkItem;
  folder: Folder;
  folders: Folder[];
  showFolderName?: boolean;
  layout?: 'list' | 'grid';
  onEdit: (link: LinkItem) => void;
  onMove: (link: LinkItem, targetFolderId: string) => void;
  onDelete: (link: LinkItem) => void;
  onTogglePin?: (link: LinkItem) => void;
  onToggleWatched?: (link: LinkItem) => void;
  onToggleFavorite?: (link: LinkItem) => void;
  onRefreshPreview?: (link: LinkItem) => Promise<void>;
  onPlayVideo?: (link: LinkItem) => void;
  onPreviewImage?: (link: LinkItem) => void;
  onTagClick?: (tag: string) => void;
  inQueue?: boolean;
  onToggleQueue?: (link: LinkItem) => void;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (link: LinkItem) => void;
}

export function LinkCard({
  link,
  folder,
  folders,
  showFolderName = false,
  layout = 'list',
  onEdit,
  onMove,
  onDelete,
  onTogglePin,
  onToggleWatched,
  onToggleFavorite,
  onRefreshPreview,
  onPlayVideo,
  onPreviewImage,
  onTagClick,
  inQueue = false,
  onToggleQueue,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}: LinkCardProps) {
  const { t, dir, isRTL, formatDate } = useI18n();
  const { prefs } = usePreferences();
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [videoChoiceOpen, setVideoChoiceOpen] = useState(false);
  const [showMoveList, setShowMoveList] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const swipeHapticRef = useRef(false);
  const isHttpLink = /^https?:\/\//i.test((link.url || '').trim());
  const videoInfo = detectVideoUrl(link.url, {
    mediaType: link.mediaType,
    mediaMime: link.mediaMime,
    mediaFileName: link.mediaFileName,
  });
  const isLocalMedia = isLocalMediaUrl(link.url) || Boolean(videoInfo?.isOffline);
  const isLocalAudio = videoInfo?.kind === 'local-audio';
  const isSocialVideo = isSocialPlatformVideo(videoInfo);
  const allowInternalPlayer = canUseInternalPlayer(videoInfo);
  const canOpenExternalLocal =
    isAndroidContentUri(link.url) &&
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.openInExternalPlayer === 'function';
  const hasNativeExternalPlayer =
    Boolean(prefs.externalPlayer) &&
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.openInExternalPlayer === 'function';
  const localSizeText = isLocalMedia ? formatFileSize(link.mediaSize) : '';
  const watchProgressPct = link.watched
    ? 100
    : link.watchProgressSec && link.watchDurationSec && link.watchDurationSec > 0
      ? Math.min(100, Math.round((link.watchProgressSec / link.watchDurationSec) * 100))
      : 0;

  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
    setIsPressing(false);
  };

  useEffect(() => {
    setImgFailed(false);
  }, [link.img]);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
      }
    };
  }, []);

  const openOptionsSheet = () => {
    setShowMoveList(false);
    setMenuOpen(true);
  };

  const handlePointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;

    clearPressTimer();
    longPressedRef.current = false;
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    setIsPressing(true);

    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      pressStartRef.current = null;
      longPressedRef.current = true;
      setIsPressing(false);
      try {
        navigator.vibrate?.(18);
      } catch {
        // Vibration API unavailable
      }
      openOptionsSheet();
    }, 480);
  };

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    const start = pressStartRef.current;
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10) {
      clearPressTimer();
    }
  };

  const handleAnchorClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (selectionMode && onToggleSelect) {
      e.preventDefault();
      e.stopPropagation();
      onToggleSelect(link);
      return;
    }
    if (longPressedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      longPressedRef.current = false;
      return;
    }
    if (
      !videoInfo &&
      onPreviewImage &&
      isDirectImageUrl(link.url) &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey &&
      !e.altKey &&
      e.button === 0
    ) {
      e.preventDefault();
      onPreviewImage(link);
      return;
    }
    if (
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey &&
      !e.altKey &&
      e.button === 0 &&
      (!videoInfo || !allowInternalPlayer)
    ) {
      if (tryOpenInOriginalApp(link.url)) {
        e.preventDefault();
      }
      return;
    }
    if (
      videoInfo &&
      allowInternalPlayer &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey &&
      !e.altKey &&
      e.button === 0
    ) {
      if (isLocalMedia) {
        e.preventDefault();
        if (
          !isLocalAudio &&
          prefs.videoPlayerMode === 'external' &&
          canOpenExternalLocal &&
          prefs.externalPlayer
        ) {
          const launched = window.ShareLinkNative?.openInExternalPlayer?.(
            link.url,
            prefs.externalPlayer.packageName,
            prefs.externalPlayer.activityName || ''
          );
          if (!launched && onPlayVideo) {
            onPlayVideo(link);
          }
          return;
        }
        if (!isLocalAudio && prefs.videoPlayerMode === 'ask' && canOpenExternalLocal && onPlayVideo) {
          setVideoChoiceOpen(true);
          return;
        }
        if (onPlayVideo) {
          onPlayVideo(link);
        }
        return;
      }

      if (prefs.videoPlayerMode === 'internal' && onPlayVideo) {
        e.preventDefault();
        onPlayVideo(link);
        return;
      }
      if (prefs.videoPlayerMode === 'external') {
        // Social platform pages (Facebook, YouTube, Instagram, TikTok, etc.) are web pages, not direct media streams:
        // open them in their official app (with automatic browser fallback) instead of forcing Mi Video / VLC.
        if (isSocialVideo) {
          if (tryOpenInOriginalApp(link.url)) {
            e.preventDefault();
          }
          return;
        }
        if (
          prefs.externalPlayer &&
          typeof window.ShareLinkNative?.openInExternalPlayer === 'function'
        ) {
          e.preventDefault();
          const launched = window.ShareLinkNative.openInExternalPlayer(
            link.url,
            prefs.externalPlayer.packageName,
            prefs.externalPlayer.activityName || ''
          );
          if (!launched) {
            if (!tryOpenInOriginalApp(link.url)) {
              window.open(link.url, '_blank', 'noopener,noreferrer');
            }
          }
        }
        return;
      }
      if (onPlayVideo) {
        e.preventDefault();
        setVideoChoiceOpen(true);
      }
    }
  };

  const handleAnchorContextMenu = (e: MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    e.preventDefault();
    clearPressTimer();
    longPressedRef.current = true;
    openOptionsSheet();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
    setMenuOpen(false);
  };

  const isLocalImage = isLocalImageUrl(link.url) || isPhonePath(link.url);
  const domain = isLocalMedia
    ? localSizeText
      ? `${t.offlineBadge} · ${localSizeText}`
      : t.offlineBadge
    : isLocalImage
      ? t.phoneImageLabel
      : extractDomain(link.url);
  const shortDomain = isLocalMedia
    ? videoInfo?.extension || t.offlineBadge
    : isLocalImage
      ? t.phoneImageLabel
      : domain.replace(/\.(com|net|org|io|me|tv|be)$/i, '');
  const savedDate = formatDate(link.ts);
  const otherFolders = folders.filter((f) => f.id !== link.folderId);
  const textAlign = isRTL ? 'text-right' : 'text-left';
  const rowDir = prefs.imageAlign === 'right' ? 'rtl' : 'ltr';
  const rowTextAlign = prefs.textAlign === 'right' ? 'text-right' : 'text-left';
  const metaJustify =
    (prefs.textAlign === 'right') === isRTL ? 'justify-start' : 'justify-end';
  const moreBtnMargin = prefs.imageAlign === 'right' ? '-ml-1.5' : '-mr-1.5';
  const showThumb = prefs.thumbSize !== 'hidden';
  const thumbWidthClass = showThumb
    ? THUMB_SIZE_CLASSES[prefs.thumbSize as Exclude<typeof prefs.thumbSize, 'hidden'>]
    : '';
  const showDateRow = prefs.showDate && Boolean(savedDate);
  const showDomainInMeta = prefs.showDomain;

  return (
    <>
      {layout === 'grid' ? (
        <div className="relative overflow-hidden touch-pan-y rounded-2xl h-full">
          {swipeX !== 0 && !selectionMode && (
            <div
              aria-hidden="true"
              className={`absolute inset-0 flex items-center justify-between px-3 pointer-events-none transition-colors ${
                (swipeX > 0 && isRTL) || (swipeX < 0 && !isRTL)
                  ? 'bg-rose-500/15'
                  : 'bg-pink-500/15'
              }`}
            >
              <span
                className={`text-xs font-bold inline-flex items-center gap-1 ${
                  swipeX > 0 ? 'opacity-100' : 'opacity-0'
                } ${isRTL ? 'text-rose-600' : 'text-rose-500'}`}
              >
                {isRTL ? (
                  <Trash2 className="w-5 h-5" />
                ) : (
                  <Heart className={`w-5 h-5 ${link.favorite ? '' : 'fill-current'}`} />
                )}
              </span>
              <span
                className={`text-xs font-bold inline-flex items-center gap-1 ${
                  swipeX < 0 ? 'opacity-100' : 'opacity-0'
                } ${isRTL ? 'text-rose-500' : 'text-rose-600'}`}
              >
                {isRTL ? (
                  <Heart className={`w-5 h-5 ${link.favorite ? '' : 'fill-current'}`} />
                ) : (
                  <Trash2 className="w-5 h-5" />
                )}
              </span>
            </div>
          )}
        <article
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={clearPressTimer}
          onPointerCancel={clearPressTimer}
          onPointerLeave={clearPressTimer}
          onTouchStart={(e: TouchEvent<HTMLElement>) => {
            if (selectionMode) return;
            const touch = e.touches[0];
            if (!touch) return;
            swipeHapticRef.current = false;
            swipeStartRef.current = { x: touch.clientX, y: touch.clientY, active: false };
          }}
          onTouchMove={(e: TouchEvent<HTMLElement>) => {
            const st = swipeStartRef.current;
            const touch = e.touches[0];
            if (!st || !touch) return;
            const dx = touch.clientX - st.x;
            const dy = touch.clientY - st.y;
            if (!st.active) {
              if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
                swipeStartRef.current = null;
                return;
              }
              if (Math.abs(dx) > 18) {
                st.active = true;
                clearPressTimer();
              } else {
                return;
              }
            }
            const clamped = Math.max(-84, Math.min(84, dx));
            if (Math.abs(clamped) >= 64 && !swipeHapticRef.current) {
              swipeHapticRef.current = true;
              try {
                navigator.vibrate?.(12);
              } catch {
                // Ignore vibration errors
              }
            } else if (Math.abs(clamped) < 60 && swipeHapticRef.current) {
              swipeHapticRef.current = false;
            }
            setSwipeX(clamped);
          }}
          onTouchEnd={() => {
            if (!swipeStartRef.current) {
              setSwipeX(0);
              return;
            }
            if (swipeX >= 64) {
              if (isRTL) onDelete(link);
              else onToggleFavorite?.(link);
            } else if (swipeX <= -64) {
              if (isRTL) onToggleFavorite?.(link);
              else onDelete(link);
            }
            swipeStartRef.current = null;
            swipeHapticRef.current = false;
            setSwipeX(0);
          }}
          onTouchCancel={() => {
            swipeStartRef.current = null;
            swipeHapticRef.current = false;
            setSwipeX(0);
          }}
          onContextMenu={handleAnchorContextMenu}
          style={{
            transform: swipeX ? `translate3d(${swipeX}px, 0, 0)` : undefined,
            transition: swipeX ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className={`group flex flex-col rounded-2xl border overflow-hidden select-none h-full th-row transition-colors ${
            selected
              ? 'border-[var(--th-accent)] ring-2 ring-[var(--th-accent)]/40'
              : 'th-border'
          } ${isPressing ? 'th-row-pressing' : ''}`}
        >
          {showThumb && (
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              onClick={handleAnchorClick}
              onContextMenu={handleAnchorContextMenu}
              className="relative w-full aspect-video bg-neutral-100 shrink-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--th-ring)] [-webkit-touch-callout:none]"
              aria-label={t.openLinkAria(link.title)}
            >
              {link.img && !imgFailed ? (
                <img
                  src={link.img}
                  alt={link.title}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <div
                  className="w-full h-full flex flex-col items-center justify-center gap-1 px-2 text-center pointer-events-none"
                  style={{
                    background: `linear-gradient(135deg, ${folder.color}28, ${folder.color}10 85%)`,
                  }}
                >
                  {isLocalAudio ? (
                    <Headphones className="w-6 h-6" style={{ color: folder.color }} />
                  ) : (
                    <Link2 className="w-5 h-5" style={{ color: folder.color }} />
                  )}
                  <span className="font-mono-ltr text-[10.5px] th-muted truncate max-w-full">
                    {shortDomain}
                  </span>
                </div>
              )}
              {selectionMode && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleSelect?.(link);
                  }}
                  aria-label={link.title}
                  aria-pressed={selected}
                  className={`absolute top-1.5 start-1.5 z-10 w-6 h-6 rounded-full flex items-center justify-center shadow cursor-pointer transition-colors ${
                    selected
                      ? 'th-cta'
                      : 'bg-black/60 text-white border border-white/70'
                  }`}
                >
                  {selected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : null}
                </button>
              )}
              {!selectionMode && (link.pinned || link.favorite) && (
                <div className="absolute top-1.5 left-1.5 flex items-center gap-1 pointer-events-none">
                  {link.favorite && (
                    <span
                      className="w-6 h-6 rounded-full bg-black/65 text-rose-500 flex items-center justify-center shadow"
                      aria-label={t.favoritesTitle}
                    >
                      <Heart className="w-3.5 h-3.5 fill-rose-500" />
                    </span>
                  )}
                  {link.pinned && (
                    <span
                      className="w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center"
                      aria-label={t.pinnedBadge}
                    >
                      <Pin className="w-3 h-3 fill-current" />
                    </span>
                  )}
                </div>
              )}
              {videoInfo && (
                <span
                  className="absolute bottom-1.5 left-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center pointer-events-none"
                  aria-label={t.videoBadgeLabel}
                >
                  {isLocalAudio ? (
                    <Headphones className="w-3 h-3" />
                  ) : (
                    <Play className="w-3 h-3 fill-current ms-0.5" />
                  )}
                </span>
              )}
              {link.watched && (
                <span
                  className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center pointer-events-none shadow"
                  aria-label={t.watchedBadge}
                  title={t.watchedBadge}
                >
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              )}
              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-semibold leading-none font-mono-ltr max-w-[70%] truncate pointer-events-none">
                {shortDomain}
              </span>
              {watchProgressPct > 0 && (
                <span className="absolute bottom-0 inset-x-0 h-1 bg-black/40 pointer-events-none">
                  <span
                    className="block h-full bg-emerald-400"
                    style={{ width: `${watchProgressPct}%` }}
                  />
                </span>
              )}
            </a>
          )}

          <div className="p-2.5 flex-1 flex flex-col justify-between gap-2 min-w-0">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              dir={dir}
              onClick={handleAnchorClick}
              onContextMenu={handleAnchorContextMenu}
              className={`block min-w-0 ${rowTextAlign} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)] rounded-lg [-webkit-touch-callout:none]`}
            >
              <h3 className="text-[13.5px] font-semibold th-text leading-[1.35] line-clamp-2 break-words">
                {!showThumb && link.pinned && (
                  <Pin
                    className="w-3 h-3 th-accent-text fill-current inline-block align-[-2px] mx-1"
                    aria-label={t.pinnedBadge}
                  />
                )}
                {link.title}
              </h3>

              {(showFolderName || showDomainInMeta) && (
                <p className="text-[11.5px] th-muted truncate mt-1">
                  {showFolderName ? `${folder.icon || '📁'} ${folder.name}` : domain}
                </p>
              )}
            </a>

            {Array.isArray(link.tags) && link.tags.length > 0 && (
              <div className="flex flex-wrap gap-1 min-w-0">
                {link.tags.slice(0, 3).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectionMode && onToggleSelect) {
                        onToggleSelect(link);
                      } else {
                        onTagClick?.(tag);
                      }
                    }}
                    className="px-1.5 py-0.5 rounded-full th-pill text-[10px] font-semibold th-muted hover:opacity-80 truncate max-w-[100%] cursor-pointer"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-1.5 min-w-0 pt-0.5">
              <div className="text-[11px] th-muted tabular-nums truncate min-w-0">
                {showDateRow ? (
                  <WesternDigits text={savedDate} />
                ) : showFolderName && showDomainInMeta ? (
                  shortDomain
                ) : (
                  ''
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(link)}
                    aria-label={link.favorite ? t.favoriteRemoveLabel : t.favoriteAddLabel}
                    aria-pressed={Boolean(link.favorite)}
                    className="w-7 h-7 -m-0.5 rounded-full flex items-center justify-center th-icon-btn transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)]"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        link.favorite ? 'text-rose-500 fill-rose-500' : 'th-muted'
                      }`}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={openOptionsSheet}
                  aria-label={t.linkOptionsAria(link.title)}
                  className="w-7 h-7 -m-1 rounded-full flex items-center justify-center th-icon-btn transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)]"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </article>
        </div>
      ) : (
        <div className="relative overflow-hidden touch-pan-y">
          {swipeX !== 0 && !selectionMode && (
            <div
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-between px-5 pointer-events-none"
            >
              <span
                className={`text-xs font-bold inline-flex items-center gap-1.5 ${
                  swipeX > 0 ? 'opacity-100' : 'opacity-0'
                } ${isRTL ? 'text-rose-600' : 'text-rose-500'}`}
              >
                {isRTL ? (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>{t.delete}</span>
                  </>
                ) : (
                  <>
                    <Heart className={`w-4 h-4 ${link.favorite ? '' : 'fill-current'}`} />
                    <span>{t.favoritesTitle}</span>
                  </>
                )}
              </span>
              <span
                className={`text-xs font-bold inline-flex items-center gap-1.5 ${
                  swipeX < 0 ? 'opacity-100' : 'opacity-0'
                } ${isRTL ? 'text-rose-500' : 'text-rose-600'}`}
              >
                {isRTL ? (
                  <>
                    <Heart className={`w-4 h-4 ${link.favorite ? '' : 'fill-current'}`} />
                    <span>{t.favoritesTitle}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>{t.delete}</span>
                  </>
                )}
              </span>
            </div>
          )}
          <article
            dir={rowDir}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={clearPressTimer}
            onPointerCancel={clearPressTimer}
            onPointerLeave={clearPressTimer}
            onTouchStart={(e: TouchEvent<HTMLElement>) => {
              if (selectionMode) return;
              const touch = e.touches[0];
              if (!touch) return;
              swipeHapticRef.current = false;
              swipeStartRef.current = { x: touch.clientX, y: touch.clientY, active: false };
            }}
            onTouchMove={(e: TouchEvent<HTMLElement>) => {
              const st = swipeStartRef.current;
              const touch = e.touches[0];
              if (!st || !touch) return;
              const dx = touch.clientX - st.x;
              const dy = touch.clientY - st.y;
              if (!st.active) {
                if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
                  swipeStartRef.current = null;
                  return;
                }
                if (Math.abs(dx) > 16) {
                  st.active = true;
                  clearPressTimer();
                } else {
                  return;
                }
              }
              const clamped = Math.max(-88, Math.min(88, dx));
              if (Math.abs(clamped) >= 68 && !swipeHapticRef.current) {
                swipeHapticRef.current = true;
                try {
                  navigator.vibrate?.(12);
                } catch {
                  // Ignore vibration errors
                }
              } else if (Math.abs(clamped) < 62 && swipeHapticRef.current) {
                swipeHapticRef.current = false;
              }
              setSwipeX(clamped);
            }}
            onTouchEnd={() => {
              if (!swipeStartRef.current) {
                setSwipeX(0);
                return;
              }
              if (swipeX >= 68) {
                if (isRTL) onDelete(link);
                else onToggleFavorite?.(link);
              } else if (swipeX <= -68) {
                if (isRTL) onToggleFavorite?.(link);
                else onDelete(link);
              }
              swipeStartRef.current = null;
              swipeHapticRef.current = false;
              setSwipeX(0);
            }}
            onTouchCancel={() => {
              swipeStartRef.current = null;
              swipeHapticRef.current = false;
              setSwipeX(0);
            }}
            onContextMenu={handleAnchorContextMenu}
            style={{
              transform: swipeX ? `translate3d(${swipeX}px, 0, 0)` : undefined,
              transition: swipeX ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className={`group flex items-start gap-3 py-2.5 px-3 sm:px-4 select-none th-row transition-colors ${
              selected ? 'bg-[var(--th-accent-soft)]' : ''
            } ${isPressing ? 'th-row-pressing' : ''}`}
          >
          {selectionMode && (
            <button
              type="button"
              onClick={() => onToggleSelect?.(link)}
              aria-label={link.title}
              aria-pressed={selected}
              className={`mt-2 w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                selected ? 'th-cta' : 'border-2 th-border bg-transparent'
              }`}
            >
              {selected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : null}
            </button>
          )}
          {showThumb && (
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              onClick={handleAnchorClick}
              onContextMenu={handleAnchorContextMenu}
              className={`relative ${thumbWidthClass} aspect-video rounded-xl overflow-hidden bg-neutral-100 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)] [-webkit-touch-callout:none]`}
              aria-label={t.openLinkAria(link.title)}
            >
              {link.img && !imgFailed ? (
                <img
                  src={link.img}
                  alt={link.title}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <div
                  className="w-full h-full flex flex-col items-center justify-center gap-1 px-2 text-center pointer-events-none"
                  style={{
                    background: `linear-gradient(135deg, ${folder.color}28, ${folder.color}10 85%)`,
                  }}
                >
                  {isLocalAudio ? (
                    <Headphones className="w-6 h-6" style={{ color: folder.color }} />
                  ) : (
                    <Link2 className="w-5 h-5" style={{ color: folder.color }} />
                  )}
                  <span className="font-mono-ltr text-[10.5px] th-muted truncate max-w-full">
                    {shortDomain}
                  </span>
                </div>
              )}
              {link.favorite && (
                <span
                  className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/65 text-rose-500 flex items-center justify-center pointer-events-none shadow"
                  aria-label={t.favoritesTitle}
                >
                  <Heart className="w-3.5 h-3.5 fill-rose-500" />
                </span>
              )}
              {videoInfo && (
                <span
                  className="absolute bottom-1.5 left-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center pointer-events-none"
                  aria-label={t.videoBadgeLabel}
                >
                  {isLocalAudio ? (
                    <Headphones className="w-3 h-3" />
                  ) : (
                    <Play className="w-3 h-3 fill-current ms-0.5" />
                  )}
                </span>
              )}
              {link.watched && (
                <span
                  className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center pointer-events-none shadow"
                  aria-label={t.watchedBadge}
                  title={t.watchedBadge}
                >
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              )}
              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10.5px] font-semibold leading-none font-mono-ltr max-w-[70%] truncate pointer-events-none">
                {shortDomain}
              </span>
              {watchProgressPct > 0 && (
                <span className="absolute bottom-0 inset-x-0 h-1 bg-black/40 pointer-events-none">
                  <span
                    className="block h-full bg-emerald-400"
                    style={{ width: `${watchProgressPct}%` }}
                  />
                </span>
              )}
            </a>
          )}

          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            dir={dir}
            onClick={handleAnchorClick}
            onContextMenu={handleAnchorContextMenu}
            className={`flex-1 min-w-0 pt-0.5 ${rowTextAlign} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)] rounded-lg [-webkit-touch-callout:none]`}
          >
            <h3 className="text-[15.5px] sm:text-[16px] font-semibold th-text leading-[1.35] line-clamp-2 break-words">
              {link.pinned && (
                <Pin
                  className="w-3.5 h-3.5 th-accent-text fill-current inline-block align-[-2px] mx-1"
                  aria-label={t.pinnedBadge}
                />
              )}
              {link.title}
            </h3>

            {(showFolderName || showDomainInMeta) && (
              <p className="text-[12.5px] th-muted truncate mt-1">
                {showFolderName ? `${folder.icon || '📁'} ${folder.name}` : domain}
              </p>
            )}

            {(showDateRow || (showFolderName && showDomainInMeta)) && (
              <div
                className={`flex items-center gap-x-1.5 text-[12.5px] th-muted mt-0.5 tabular-nums min-w-0 ${metaJustify}`}
              >
                {showDateRow && (
                  <span className="whitespace-nowrap shrink-0">
                    <WesternDigits text={savedDate} />
                  </span>
                )}
                {showFolderName && showDomainInMeta && showDateRow && (
                  <span aria-hidden="true">·</span>
                )}
                {showFolderName && showDomainInMeta && (
                  <span className="font-mono-ltr truncate min-w-0">{domain}</span>
                )}
              </div>
            )}
          </a>

          {Array.isArray(link.tags) && link.tags.length > 0 && !selectionMode && (
            <div className="hidden sm:flex flex-wrap gap-1 shrink-0 max-w-[160px] justify-end pt-1">
              {link.tags.slice(0, 2).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick?.(tag)}
                  className="px-2 py-0.5 rounded-full th-pill text-[10.5px] font-semibold th-muted hover:opacity-80 truncate max-w-[120px] cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-0.5 shrink-0 -mt-0.5">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(link)}
                aria-label={link.favorite ? t.favoriteRemoveLabel : t.favoriteAddLabel}
                aria-pressed={Boolean(link.favorite)}
                className="w-8 h-8 rounded-full flex items-center justify-center th-icon-btn transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)]"
              >
                <Heart
                  className={`w-[17px] h-[17px] ${
                    link.favorite ? 'text-rose-500 fill-rose-500' : 'th-muted'
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={openOptionsSheet}
              aria-label={t.linkOptionsAria(link.title)}
              className={`w-8 h-8 ${moreBtnMargin} rounded-full flex items-center justify-center th-icon-btn transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)]`}
            >
              <MoreHorizontal className="w-[18px] h-[18px]" />
            </button>
          </div>
        </article>
        </div>
      )}

      {menuOpen && (
        <div
          className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={t.linkOptionsTitle}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm th-sheet rounded-3xl sm:rounded-2xl overflow-hidden max-h-[78vh] flex flex-col shadow-2xl"
          >
            <div className="pt-2.5 px-4 pb-2.5 border-b th-border shrink-0">
              <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-2.5 sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-[15px] font-bold th-text line-clamp-2 leading-snug">
                    {link.title}
                  </h4>
                  <p className="font-mono-ltr text-xs th-muted truncate mt-0.5">
                    {isLocalMedia
                      ? `${link.mediaFileName || shortDomain}${localSizeText ? ` · ${localSizeText}` : ''}`
                      : link.url}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full th-pill flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-2 pb-3 overflow-y-auto">
              {showMoveList ? (
                <div className="space-y-0.5">
                  <div className="px-3 py-2 flex items-center justify-between">
                    <span className="text-sm font-semibold th-muted">
                      {t.chooseNewCollection}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMoveList(false)}
                      className="text-sm font-semibold th-accent-text cursor-pointer"
                    >
                      {t.back}
                    </button>
                  </div>
                  {otherFolders.map((target) => (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => {
                        onMove(link, target.id);
                        setMenuOpen(false);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-2.5 ${textAlign} text-[14.5px] transition-colors cursor-pointer`}
                    >
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0"
                        style={{ backgroundColor: `${target.color}22` }}
                      >
                        {target.icon || '📁'}
                      </span>
                      <span className="truncate font-medium">
                        {getFolderPathLabel(folders, target.id)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {videoInfo && allowInternalPlayer && onPlayVideo && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onPlayVideo(link);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-semibold transition-colors cursor-pointer ${textAlign}`}
                    >
                      <Play className="w-[18px] h-[18px] th-accent-text fill-current shrink-0" />
                      <span>{t.playInInternalPlayer}</span>
                    </button>
                  )}

                  {videoInfo && isSocialVideo && !isLocalMedia && (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (tryOpenInOriginalApp(link.url)) {
                          e.preventDefault();
                        }
                        setMenuOpen(false);
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors"
                    >
                      <ExternalLink className="w-[18px] h-[18px] th-accent-text shrink-0" />
                      <span>{t.openInOriginalApp(videoInfo.platformLabel)}</span>
                    </a>
                  )}

                  {(!isLocalMedia || canOpenExternalLocal) && !isSocialVideo && (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (isLocalMedia && canOpenExternalLocal) {
                          e.preventDefault();
                          window.ShareLinkNative?.openInExternalPlayer?.(
                            link.url,
                            prefs.externalPlayer?.packageName || '',
                            prefs.externalPlayer?.activityName || ''
                          );
                        } else if (!isLocalMedia && tryOpenInOriginalApp(link.url)) {
                          e.preventDefault();
                        }
                        setMenuOpen(false);
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors"
                    >
                      <ExternalLink className="w-[18px] h-[18px] th-accent-text shrink-0" />
                      <span>{t.openLink}</span>
                    </a>
                  )}

                  {videoInfo && isSocialVideo && !isLocalMedia && hasNativeExternalPlayer && prefs.externalPlayer && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        window.ShareLinkNative?.openInExternalPlayer?.(
                          link.url,
                          prefs.externalPlayer!.packageName,
                          prefs.externalPlayer!.activityName || ''
                        );
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14px] font-medium th-muted transition-colors cursor-pointer ${textAlign}`}
                    >
                      <Play className="w-[16px] h-[16px] th-muted shrink-0" />
                      <span>{t.tryExternalPlayerSecondary(prefs.externalPlayer.label)}</span>
                    </button>
                  )}

                  {!isLocalMedia && (
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      {copied ? (
                        <Check className="w-[18px] h-[18px] text-emerald-600 shrink-0" />
                      ) : (
                        <Copy className="w-[18px] h-[18px] th-muted shrink-0" />
                      )}
                      <span>{copied ? t.linkCopied : t.copyLink}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void shareSavedLink(link).then((res) => {
                        if (res === 'copied') {
                          setCopied(true);
                          window.setTimeout(() => setCopied(false), 1800);
                        }
                      });
                    }}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                  >
                    <Share2 className="w-[18px] h-[18px] th-accent-text shrink-0" />
                    <span>{t.shareItemBtn}</span>
                  </button>

                  {isHttpLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        window.dispatchEvent(
                          new CustomEvent<LinkItem>('sharelink-show-qr', { detail: link })
                        );
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      <QrCode className="w-[18px] h-[18px] th-accent-text shrink-0" />
                      <span>{t.qrCodeBtn}</span>
                    </button>
                  )}

                  {onToggleFavorite && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleFavorite(link);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      <Heart
                        className={`w-[18px] h-[18px] shrink-0 ${
                          link.favorite ? 'text-rose-500 fill-rose-500' : 'th-muted'
                        }`}
                      />
                      <span>{link.favorite ? t.favoriteRemoveLabel : t.favoriteAddLabel}</span>
                    </button>
                  )}

                  {onTogglePin && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onTogglePin(link);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      {link.pinned ? (
                        <PinOff className="w-[18px] h-[18px] th-accent-text shrink-0" />
                      ) : (
                        <Pin className="w-[18px] h-[18px] th-accent-text shrink-0" />
                      )}
                      <span>{link.pinned ? t.unpinLabel : t.pinLabel}</span>
                    </button>
                  )}

                  {videoInfo && onToggleWatched && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleWatched(link);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      {link.watched ? (
                        <Circle className="w-[18px] h-[18px] th-muted shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-[18px] h-[18px] text-emerald-600 shrink-0" />
                      )}
                      <span>{link.watched ? t.markUnwatchedBtn : t.markWatchedBtn}</span>
                    </button>
                  )}

                  {videoInfo && onToggleQueue && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleQueue(link);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      {inQueue ? (
                        <ListChecks className="w-[18px] h-[18px] text-emerald-600 shrink-0" />
                      ) : (
                        <ListPlus className="w-[18px] h-[18px] th-accent-text shrink-0" />
                      )}
                      <span>{inQueue ? t.removeFromQueueBtn : t.addToQueueBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(link);
                    }}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                  >
                    <Pencil className="w-[18px] h-[18px] th-muted shrink-0" />
                    <span>{t.editLink}</span>
                  </button>

                  {onRefreshPreview && !isLocalMedia && (
                    <button
                      type="button"
                      disabled={refreshing}
                      onClick={() => {
                        setRefreshing(true);
                        void onRefreshPreview(link).finally(() => {
                          setRefreshing(false);
                          setMenuOpen(false);
                        });
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item disabled:opacity-60 flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      {refreshing ? (
                        <Loader2 className="w-[18px] h-[18px] animate-spin th-accent-text shrink-0" />
                      ) : (
                        <RefreshCw className="w-[18px] h-[18px] th-muted shrink-0" />
                      )}
                      <span>{refreshing ? t.fetchingThumbnail : t.fetchThumbnail}</span>
                    </button>
                  )}

                  {otherFolders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowMoveList(true)}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium transition-colors cursor-pointer ${textAlign}`}
                    >
                      <FolderInput className="w-[18px] h-[18px] th-muted shrink-0" />
                      <span>{t.moveToAnotherCollection}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onDelete(link);
                    }}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl bg-rose-50/80 hover:bg-rose-100 active:bg-rose-100 flex items-center gap-3 text-[14.5px] font-semibold text-rose-600 transition-colors cursor-pointer ${textAlign} mt-1`}
                  >
                    <Trash2 className="w-[18px] h-[18px] shrink-0" />
                    <span>{t.deleteLink}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {videoChoiceOpen && videoInfo && allowInternalPlayer && onPlayVideo && (
        <div
          className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVideoChoiceOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={t.videoChoiceTitle}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm th-sheet rounded-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="pt-2.5 px-4 pb-3 border-b th-border">
              <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-2.5 sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {link.img && !imgFailed ? (
                    <img
                      src={link.img}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-14 aspect-video rounded-lg object-cover shrink-0 bg-neutral-100"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
                      <Play className="w-4 h-4 fill-current ms-0.5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <h4 className="text-[14.5px] font-bold th-text line-clamp-2 leading-snug">
                      {link.title}
                    </h4>
                    <p className="text-[11.5px] th-muted mt-0.5 font-medium">
                      {videoInfo.extension || videoInfo.platformLabel} · {t.videoChoiceDesc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVideoChoiceOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full th-pill flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setVideoChoiceOpen(false);
                  onPlayVideo(link);
                }}
                className={`w-full min-h-[54px] px-4 py-2.5 rounded-2xl th-cta flex items-center gap-3 transition-colors cursor-pointer ${textAlign}`}
              >
                <span className="w-9 h-9 rounded-full bg-white/18 flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-current ms-0.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-bold leading-tight">
                    {t.playInInternalPlayer}
                  </div>
                  <div className="text-[11.5px] opacity-80 mt-0.5 leading-tight">
                    {t.playInInternalPlayerDesc}
                  </div>
                </div>
              </button>

              {isSocialVideo && !isLocalMedia ? (
                <>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (tryOpenInOriginalApp(link.url)) {
                        e.preventDefault();
                      }
                      setVideoChoiceOpen(false);
                    }}
                    className={`w-full min-h-[54px] px-4 py-2.5 rounded-2xl th-pill flex items-center gap-3 transition-colors ${textAlign}`}
                  >
                    <span className="w-9 h-9 rounded-full th-accent-soft flex items-center justify-center shrink-0">
                      <ExternalLink className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold th-text leading-tight">
                        {t.openInOriginalApp(videoInfo.platformLabel)}
                      </div>
                      <div className="text-[11.5px] th-muted mt-0.5 leading-tight">
                        {t.openInOriginalAppFallbackDesc}
                      </div>
                    </div>
                  </a>

                  {hasNativeExternalPlayer && prefs.externalPlayer && (
                    <button
                      type="button"
                      onClick={() => {
                        setVideoChoiceOpen(false);
                        window.ShareLinkNative?.openInExternalPlayer?.(
                          link.url,
                          prefs.externalPlayer!.packageName,
                          prefs.externalPlayer!.activityName || ''
                        );
                      }}
                      className={`w-full min-h-[44px] px-4 py-2 rounded-xl th-sheet-item border th-border flex items-center gap-3 transition-colors cursor-pointer ${textAlign}`}
                    >
                      <span className="w-7 h-7 rounded-full th-pill flex items-center justify-center shrink-0">
                        <Play className="w-3.5 h-3.5 th-muted ms-0.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold th-text leading-tight">
                          {t.tryExternalPlayerSecondary(prefs.externalPlayer.label)}
                        </div>
                        <div className="text-[11px] th-muted mt-0.5 leading-tight">
                          {t.socialPlayerHint}
                        </div>
                      </div>
                    </button>
                  )}
                </>
              ) : (
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (
                      (isLocalMedia && canOpenExternalLocal) ||
                      (prefs.externalPlayer &&
                        typeof window.ShareLinkNative?.openInExternalPlayer === 'function')
                    ) {
                      e.preventDefault();
                      setVideoChoiceOpen(false);
                      window.ShareLinkNative?.openInExternalPlayer?.(
                        link.url,
                        prefs.externalPlayer?.packageName || '',
                        prefs.externalPlayer?.activityName || ''
                      );
                      return;
                    }
                    setVideoChoiceOpen(false);
                  }}
                  className={`w-full min-h-[54px] px-4 py-2.5 rounded-2xl th-pill flex items-center gap-3 transition-colors ${textAlign}`}
                >
                  <span className="w-9 h-9 rounded-full th-accent-soft flex items-center justify-center shrink-0">
                    <ExternalLink className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold th-text leading-tight">
                      {t.openInExternalPlayerBtn(
                        prefs.externalPlayer?.label || videoInfo.platformLabel
                      )}
                    </div>
                    <div className="text-[11.5px] th-muted mt-0.5 leading-tight">
                      {t.openInExternalPlayerDesc}
                    </div>
                  </div>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
