import { useEffect, useRef, useState, type DragEvent, type TouchEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderOpen,
  FolderPlus,
  Heart,
  ListVideo,
  Lock,
  LockOpen,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Play,
  PlayCircle,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { extractDomain, formatFileSize, getFolderBreadcrumb } from '../lib/db';
import { useI18n, WesternDigits } from '../lib/i18n';
import { THUMB_SIZE_CLASSES, usePreferences } from '../lib/preferences';
import { HOME_FILTER_ORDER, type LinkSourceId } from '../lib/sources';
import type { Folder, LinkItem } from '../types';

interface CollectionsHomeProps {
  folders: Folder[];
  allFolders?: Folder[];
  totalLinksCount: number;
  favoriteLinksCount?: number;
  continueLinksCount?: number;
  continueLinks?: LinkItem[];
  trashCount?: number;
  newThisWeekCount?: number;
  unwatchedCount?: number;
  totalLocalBytes?: number;
  activeHomeFilter?: LinkSourceId;
  onSelectHomeFilter?: (filter: LinkSourceId) => void;
  onOpenRandomLink?: () => void;
  onPlayContinueLink?: (link: LinkItem) => void;
  latestGlobalThumb?: string;
  latestFavoriteThumb?: string;
  latestContinueThumb?: string;
  linkCountsByFolder: Record<string, number>;
  subFolderCounts?: Record<string, number>;
  folderThumbnails: Record<string, string>;
  folderCollages?: Record<string, string[]>;
  showAllRow?: boolean;
  showFavoritesRow?: boolean;
  showParentPath?: boolean;
  onOpenFolder: (folderId: string) => void;
  onOpenTrash?: () => void;
  onOpenNewFolder: () => void;
  onAddSubFolder?: (parentId: string) => void;
  onEditFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
  onTogglePinFolder?: (folder: Folder) => void;
  onToggleLockFolder?: (folder: Folder) => void;
  onReorderFolders?: (orderedIds: string[]) => void;
  unlockedFolderIds?: Set<string>;
}

function FolderCover({
  folder,
  singleThumb,
  collage,
  locked,
  isPlaylist,
  aspectClass = 'aspect-video',
  roundedClass = 'rounded-xl',
  showBadge = true,
}: {
  folder: Folder;
  singleThumb?: string;
  collage?: string[];
  locked?: boolean;
  isPlaylist?: boolean;
  aspectClass?: string;
  roundedClass?: string;
  showBadge?: boolean;
}) {
  const pics = (collage || []).filter(Boolean).slice(0, 4);
  const useCollage = pics.length >= 2;

  return (
    <div
      className={`relative w-full ${aspectClass} ${roundedClass} overflow-hidden bg-[color-mix(in_srgb,var(--th-text)_9%,var(--th-surface-solid))]`}
    >
      {useCollage ? (
        <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-[1.5px] bg-[var(--th-border)]">
          {[0, 1, 2, 3].map((idx) => {
            const src = pics[idx];
            if (!src) {
              return (
                <div
                  key={idx}
                  className="w-full h-full flex items-center justify-center text-sm"
                  style={{
                    background: `linear-gradient(135deg, ${folder.color}30, ${folder.color}12)`,
                    color: folder.color,
                  }}
                >
                  {folder.icon || '📁'}
                </div>
              );
            }
            return (
              <img
                key={idx}
                src={src}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            );
          })}
        </div>
      ) : singleThumb ? (
        <img
          src={singleThumb}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center text-2xl sm:text-3xl"
          style={{
            background: `linear-gradient(135deg, ${folder.color}42, ${folder.color}1E)`,
            color: folder.color,
          }}
        >
          {folder.icon || '📁'}
        </div>
      )}

      {showBadge && locked && (
        <span className="absolute top-1.5 start-1.5 w-6 h-6 rounded-full bg-black/70 text-white backdrop-blur-[2px] flex items-center justify-center shadow-sm">
          <Lock className="w-3 h-3" />
        </span>
      )}
      {showBadge && isPlaylist && (
        <span className="absolute bottom-1.5 end-1.5 w-6 h-6 sm:w-[26px] sm:h-[26px] rounded-full bg-black/72 text-white backdrop-blur-[2px] flex items-center justify-center shadow-sm">
          <ListVideo className="w-3.5 h-3.5" />
        </span>
      )}
    </div>
  );
}

function SwipeableFolderRow({
  children,
  isRTL,
  onSwipePin,
  onSwipeDelete,
  canDelete,
  pinned,
  pinLabel,
  unpinLabel,
  deleteLabel,
}: {
  children: React.ReactNode;
  isRTL: boolean;
  onSwipePin?: () => void;
  onSwipeDelete?: () => void;
  canDelete: boolean;
  pinned?: boolean;
  pinLabel: string;
  unpinLabel: string;
  deleteLabel: string;
}) {
  const [offsetX, setOffsetX] = useState(0);
  const startRef = useRef<{ x: number; y: number; active: boolean } | null>(null);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    startRef.current = { x: touch.clientX, y: touch.clientY, active: false };
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const st = startRef.current;
    const touch = e.touches[0];
    if (!st || !touch) return;
    const dx = touch.clientX - st.x;
    const dy = touch.clientY - st.y;
    if (!st.active) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        startRef.current = null;
        return;
      }
      if (Math.abs(dx) > 14) {
        st.active = true;
      } else {
        return;
      }
    }
    const clamped = Math.max(-88, Math.min(88, dx));
    setOffsetX(clamped);
  };

  const handleTouchEnd = () => {
    if (!startRef.current) {
      setOffsetX(0);
      return;
    }
    const threshold = 64;
    if (offsetX >= threshold) {
      const action = isRTL ? (canDelete ? onSwipeDelete : undefined) : onSwipePin;
      action?.();
    } else if (offsetX <= -threshold) {
      const action = isRTL ? onSwipePin : (canDelete ? onSwipeDelete : undefined);
      action?.();
    }
    startRef.current = null;
    setOffsetX(0);
  };

  return (
    <div className="relative overflow-hidden touch-pan-y">
      {offsetX !== 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-between px-5 pointer-events-none"
        >
          <span
            className={`text-xs font-bold inline-flex items-center gap-1.5 ${
              offsetX > 0 ? 'opacity-100' : 'opacity-0'
            } ${isRTL ? 'text-rose-600' : 'th-accent-text'}`}
          >
            {isRTL ? (
              canDelete ? (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>{deleteLabel}</span>
                </>
              ) : null
            ) : (
              <>
                {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                <span>{pinned ? unpinLabel : pinLabel}</span>
              </>
            )}
          </span>
          <span
            className={`text-xs font-bold inline-flex items-center gap-1.5 ${
              offsetX < 0 ? 'opacity-100' : 'opacity-0'
            } ${isRTL ? 'th-accent-text' : 'text-rose-600'}`}
          >
            {isRTL ? (
              <>
                {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                <span>{pinned ? unpinLabel : pinLabel}</span>
              </>
            ) : canDelete ? (
              <>
                <Trash2 className="w-4 h-4" />
                <span>{deleteLabel}</span>
              </>
            ) : null}
          </span>
        </div>
      )}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{
          transform: offsetX ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: offsetX ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function CollectionsHome({
  folders,
  allFolders,
  totalLinksCount,
  favoriteLinksCount = 0,
  continueLinksCount = 0,
  continueLinks = [],
  trashCount = 0,
  newThisWeekCount = 0,
  unwatchedCount = 0,
  totalLocalBytes = 0,
  activeHomeFilter = 'all',
  onSelectHomeFilter,
  onOpenRandomLink,
  onPlayContinueLink,
  latestGlobalThumb = '',
  latestFavoriteThumb = '',
  latestContinueThumb = '',
  linkCountsByFolder,
  subFolderCounts = {},
  folderThumbnails,
  folderCollages = {},
  showAllRow = true,
  showFavoritesRow = true,
  showParentPath = false,
  onOpenFolder,
  onOpenTrash,
  onOpenNewFolder,
  onAddSubFolder,
  onEditFolder,
  onDeleteFolder,
  onTogglePinFolder,
  onToggleLockFolder,
  onReorderFolders,
  unlockedFolderIds,
}: CollectionsHomeProps) {
  const { t, dir, isRTL } = useI18n();
  const { prefs } = usePreferences();
  const lookupFolders = allFolders || folders;
  const [page, setPage] = useState(0);
  const [menuFolder, setMenuFolder] = useState<Folder | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const isClassic = prefs.homeLayout === 'classic' || !showAllRow;
  const isEditorial = prefs.homeLayout === 'editorial' && showAllRow;
  const isBento = prefs.homeLayout === 'bento' && showAllRow;
  const isMobilis = prefs.homeLayout === 'mobiliscare' && showAllRow;
  const isModern = prefs.homeLayout === 'modern' && showAllRow;

  const combinedItems: Array<
    | { kind: 'all' }
    | { kind: 'favorites' }
    | { kind: 'continue' }
    | { kind: 'folder'; folder: Folder }
    | { kind: 'trash' }
  > = isClassic
    ? [
        ...(showAllRow ? [{ kind: 'all' as const }] : []),
        ...(showAllRow && showFavoritesRow ? [{ kind: 'favorites' as const }] : []),
        ...(showAllRow && continueLinksCount > 0 ? [{ kind: 'continue' as const }] : []),
        ...folders.map((folder) => ({ kind: 'folder' as const, folder })),
        ...(showAllRow && trashCount > 0 && onOpenTrash ? [{ kind: 'trash' as const }] : []),
      ]
    : folders.map((folder) => ({ kind: 'folder' as const, folder }));

  const pageSize =
    prefs.pageSize === 0 ? Math.max(1, combinedItems.length) : prefs.pageSize;
  const totalPages = Math.max(1, Math.ceil(combinedItems.length / pageSize));

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  const start = page * pageSize;
  const pageItems = combinedItems.slice(start, start + pageSize);
  const textAlign = isRTL ? 'text-right' : 'text-left';
  const rowDir = prefs.imageAlign === 'right' ? 'rtl' : 'ltr';
  const rowTextAlign = prefs.textAlign === 'right' ? 'text-right' : 'text-left';
  const moreBtnMargin = prefs.imageAlign === 'right' ? '-ml-1.5' : '-mr-1.5';
  const showThumb = prefs.thumbSize !== 'hidden';
  const thumbWidthClass = showThumb
    ? THUMB_SIZE_CLASSES[prefs.thumbSize as Exclude<typeof prefs.thumbSize, 'hidden'>]
    : '';
  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;
  const isGrid = prefs.viewMode === 'grid';

  const getFilterLabel = (id: LinkSourceId): string => {
    switch (id) {
      case 'all':
        return t.sourceAll;
      case 'youtube':
        return t.sourceYoutube;
      case 'facebook':
        return t.sourceFacebook;
      case 'instagram':
        return t.sourceInstagram;
      case 'tiktok':
        return t.sourceTiktok;
      case 'local':
        return t.filterLocal;
      case 'images':
        return t.filterImages;
      case 'unwatched':
        return t.filterUnwatched;
      default:
        return t.sourceOther;
    }
  };

  const handleDragStart = (e: DragEvent<HTMLElement>, folderId: string) => {
    if (!onReorderFolders) return;
    setDragId(folderId);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', folderId);
    } catch {
      // Ignore dataTransfer restriction
    }
  };

  const handleDragOver = (e: DragEvent<HTMLElement>, targetId: string) => {
    if (!onReorderFolders || !dragId || dragId === targetId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverId !== targetId) setDragOverId(targetId);
  };

  const handleDrop = (e: DragEvent<HTMLElement>, targetId: string) => {
    e.preventDefault();
    const sourceId = dragId || e.dataTransfer.getData('text/plain');
    setDragId(null);
    setDragOverId(null);
    if (!onReorderFolders || !sourceId || sourceId === targetId) return;
    const ids = folders.map((f) => f.id);
    const fromIdx = ids.indexOf(sourceId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onReorderFolders(next);
  };

  const moveFolderStep = (folderId: string, delta: -1 | 1) => {
    if (!onReorderFolders) return;
    const ids = folders.map((f) => f.id);
    const idx = ids.indexOf(folderId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(idx, 1);
    next.splice(nextIdx, 0, moved);
    onReorderFolders(next);
  };

  const renderFolderMeta = (folder: Folder) => {
    const count = linkCountsByFolder[folder.id] || 0;
    const subCount = subFolderCounts[folder.id] || 0;
    const isLocked = Boolean(folder.locked);
    const isUnlocked = Boolean(unlockedFolderIds?.has(folder.id));
    const breadcrumb =
      showParentPath && folder.parentId
        ? getFolderBreadcrumb(lookupFolders, folder.parentId).map((f) => f.name).join(' › ')
        : '';
    const parts: string[] = [];
    if (isLocked) parts.push(t.privateLabel);
    if (breadcrumb) parts.push(breadcrumb);
    if (subCount > 0) parts.push(t.subCount(subCount));
    parts.push(t.linksCount(count));
    return (
      <div className="flex items-center gap-1.5 text-[12.5px] sm:text-[13px] th-muted tabular-nums truncate mt-1">
        {isLocked && (
          isUnlocked
            ? <LockOpen className="w-3 h-3 shrink-0 th-accent-text" />
            : <Lock className="w-3 h-3 shrink-0" />
        )}
        {folder.pinned && <Pin className="w-3 h-3 shrink-0 th-accent-text" />}
        <span className="truncate">
          <WesternDigits text={parts.join(' · ')} />
        </span>
      </div>
    );
  };

  return (
    <section aria-label={t.collectionsAria} className="space-y-3.5">
      {/* MODERN / EDITORIAL / BENTO / MOBILISCARE TOP HEADER SECTIONS */}
      {!isClassic && (
        <>
          {isMobilis ? (
            <div className="px-3 sm:px-4 pt-2 space-y-3">
              {/* MobilisCare Hero Summary Card */}
              <div className="mc-hero-card relative rounded-[24px] p-4 sm:p-5 text-white overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-10 -end-10 w-36 h-36 rounded-full bg-white/10"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-12 -start-8 w-28 h-28 rounded-full bg-white/10"
                />
                <div className="relative z-10 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-white/85 truncate">
                      {t.heroTotalSavedLabel}
                    </p>
                    <div className="text-[32px] font-extrabold leading-none tracking-tight mt-1 tabular-nums">
                      <WesternDigits text={totalLinksCount} />
                    </div>
                  </div>
                  {onOpenRandomLink && totalLinksCount > 0 && (
                    <button
                      type="button"
                      onClick={onOpenRandomLink}
                      aria-label={t.randomLinkBtn}
                      className="min-h-[38px] px-3.5 rounded-full bg-white/18 hover:bg-white/28 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors backdrop-blur-xs"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span className="whitespace-nowrap">{t.randomLinkBtn}</span>
                    </button>
                  )}
                </div>

                <div className="relative z-10 mt-4 pt-3 border-t border-white/20 grid grid-cols-3 divide-x rtl:divide-x-reverse divide-white/20 text-center">
                  <div className="px-2 min-w-0">
                    <div className="text-[16px] font-bold leading-tight tabular-nums">
                      <WesternDigits text={folders.length} />
                    </div>
                    <div className="text-[11px] text-white/80 truncate mt-0.5">
                      {t.heroCollectionsLabel}
                    </div>
                  </div>
                  <div className="px-2 min-w-0">
                    <div className="text-[16px] font-bold leading-tight tabular-nums">
                      <WesternDigits text={newThisWeekCount} />
                    </div>
                    <div className="text-[11px] text-white/80 truncate mt-0.5">
                      {t.heroWeekLabel}
                    </div>
                  </div>
                  <div className="px-2 min-w-0">
                    <div className="text-[16px] font-bold leading-tight tabular-nums">
                      <WesternDigits
                        text={totalLocalBytes > 0 ? formatFileSize(totalLocalBytes) : unwatchedCount}
                      />
                    </div>
                    <div className="text-[11px] text-white/80 truncate mt-0.5">
                      {totalLocalBytes > 0 ? t.offlineBadge : t.heroUnwatchedLabel}
                    </div>
                  </div>
                </div>
              </div>

              {/* MobilisCare Quick Actions Icon Row */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFolder('all')}
                  className="mc-quick-btn rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all"
                >
                  <span className="w-10 h-10 rounded-full th-accent-soft flex items-center justify-center shrink-0">
                    <Bookmark className="w-[18px] h-[18px] fill-current" />
                  </span>
                  <span className="text-[11.5px] font-semibold th-text leading-tight line-clamp-1">
                    {t.allSaved}
                  </span>
                </button>

                {showFavoritesRow ? (
                  <button
                    type="button"
                    onClick={() => onOpenFolder('favorites')}
                    className="mc-quick-btn rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all"
                  >
                    <span className="w-10 h-10 rounded-full bg-rose-500/12 text-rose-500 flex items-center justify-center shrink-0">
                      <Heart className="w-[18px] h-[18px] fill-current" />
                    </span>
                    <span className="text-[11.5px] font-semibold th-text leading-tight line-clamp-1">
                      {t.favoritesTitle}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNewFolder}
                    className="mc-quick-btn rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all"
                  >
                    <span className="w-10 h-10 rounded-full th-accent-soft flex items-center justify-center shrink-0">
                      <FolderPlus className="w-[18px] h-[18px]" />
                    </span>
                    <span className="text-[11.5px] font-semibold th-text leading-tight line-clamp-1">
                      {t.newCollectionShort}
                    </span>
                  </button>
                )}

                {continueLinksCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => onOpenFolder('continue')}
                    className="mc-quick-btn rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all"
                  >
                    <span className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                      <PlayCircle className="w-[18px] h-[18px]" />
                    </span>
                    <span className="text-[11.5px] font-semibold th-text leading-tight line-clamp-1">
                      {t.continueWatchingTitle}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNewFolder}
                    className="mc-quick-btn rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all"
                  >
                    <span className="w-10 h-10 rounded-full th-accent-soft flex items-center justify-center shrink-0">
                      <FolderPlus className="w-[18px] h-[18px]" />
                    </span>
                    <span className="text-[11.5px] font-semibold th-text leading-tight line-clamp-1">
                      {t.newCollectionShort}
                    </span>
                  </button>
                )}

                {trashCount > 0 && onOpenTrash ? (
                  <button
                    type="button"
                    onClick={onOpenTrash}
                    className="mc-quick-btn rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all"
                  >
                    <span className="w-10 h-10 rounded-full bg-neutral-500/12 th-muted flex items-center justify-center shrink-0">
                      <Trash2 className="w-[18px] h-[18px]" />
                    </span>
                    <span className="text-[11.5px] font-semibold th-text leading-tight line-clamp-1">
                      {t.trashTitle}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNewFolder}
                    className="mc-quick-btn rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all"
                  >
                    <span className="w-10 h-10 rounded-full th-accent-soft flex items-center justify-center shrink-0">
                      <FolderPlus className="w-[18px] h-[18px]" />
                    </span>
                    <span className="text-[11.5px] font-semibold th-text leading-tight line-clamp-1">
                      {t.newCollectionShort}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Quiet Stats Strip + Random Rediscovery */
            <div className="px-3 sm:px-4 pt-2 flex items-center justify-between gap-2">
              <p className="text-[12.5px] th-muted tabular-nums truncate">
                <WesternDigits text={t.statsNewThisWeek(newThisWeekCount)} />
                <span aria-hidden="true"> · </span>
                <WesternDigits text={t.statsUnwatched(unwatchedCount)} />
                {totalLocalBytes > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <WesternDigits text={t.statsLocalSize(formatFileSize(totalLocalBytes))} />
                  </>
                )}
              </p>
              {onOpenRandomLink && totalLinksCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenRandomLink}
                  className="min-h-[32px] px-2.5 rounded-full th-pill text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Shuffle className="w-3.5 h-3.5 th-accent-text" />
                  <span className="whitespace-nowrap">{t.randomLinkBtn}</span>
                </button>
              )}
            </div>
          )}

          {/* Visible Source Filter Chips */}
          {onSelectHomeFilter && (
            <div
              className="px-3 sm:px-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              role="tablist"
              aria-label={t.sourceAll}
            >
              {HOME_FILTER_ORDER.map((filterId) => {
                const active = activeHomeFilter === filterId;
                return (
                  <button
                    key={filterId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectHomeFilter(filterId)}
                    className={`min-h-[34px] px-3.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active ? 'th-cta shadow-sm' : 'th-pill'
                    }`}
                  >
                    {getFilterLabel(filterId)}
                  </button>
                );
              })}
            </div>
          )}

          {/* Smart Quick-Access Cards (Separated from User Folders) */}
          {!isMobilis && (
          <div className="px-3 sm:px-4">
            {isBento ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenFolder('all')}
                  className="col-span-2 relative h-28 rounded-3xl overflow-hidden text-start p-4 flex flex-col justify-end cursor-pointer group"
                >
                  {latestGlobalThumb ? (
                    <img
                      src={latestGlobalThumb}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div
                      className="absolute inset-0"
                      style={{ background: 'var(--th-cta-bg)' }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                  <div className="relative z-10 text-white">
                    <div className="text-[17px] font-bold leading-tight">{t.allSaved}</div>
                    <div className="text-[12.5px] text-white/80 tabular-nums mt-0.5">
                      <WesternDigits text={t.linksCount(totalLinksCount)} />
                    </div>
                  </div>
                </button>

                {showFavoritesRow && (
                  <button
                    type="button"
                    onClick={() => onOpenFolder('favorites')}
                    className="p-3.5 rounded-2xl th-row border th-border flex flex-col justify-between gap-2 text-start cursor-pointer min-h-[84px]"
                  >
                    <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
                    <div>
                      <div className="text-[14px] font-bold th-text truncate">{t.favoritesTitle}</div>
                      <div className="text-[12px] th-muted tabular-nums">
                        <WesternDigits text={t.linksCount(favoriteLinksCount)} />
                      </div>
                    </div>
                  </button>
                )}

                {trashCount > 0 && onOpenTrash ? (
                  <button
                    type="button"
                    onClick={onOpenTrash}
                    className="p-3.5 rounded-2xl th-row border th-border flex flex-col justify-between gap-2 text-start cursor-pointer min-h-[84px]"
                  >
                    <Trash2 className="w-5 h-5 th-muted" />
                    <div>
                      <div className="text-[14px] font-bold th-text truncate">{t.trashTitle}</div>
                      <div className="text-[12px] th-muted tabular-nums">
                        <WesternDigits text={t.linksCount(trashCount)} />
                      </div>
                    </div>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNewFolder}
                    className="p-3.5 rounded-2xl th-row border th-border border-dashed flex flex-col justify-between gap-2 text-start cursor-pointer min-h-[84px]"
                  >
                    <FolderPlus className="w-5 h-5 th-accent-text" />
                    <div className="text-[14px] font-bold th-text truncate">
                      {t.newCollectionShort}
                    </div>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFolder('all')}
                  className="p-3 rounded-2xl th-row border th-border flex flex-col items-start gap-1.5 text-start cursor-pointer transition-colors"
                >
                  <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center">
                    <Bookmark className="w-4 h-4 fill-current" />
                  </span>
                  <span className="text-[13px] font-bold th-text truncate w-full">{t.allSaved}</span>
                  <span className="text-[11.5px] th-muted tabular-nums">
                    <WesternDigits text={totalLinksCount} />
                  </span>
                </button>

                {showFavoritesRow && (
                  <button
                    type="button"
                    onClick={() => onOpenFolder('favorites')}
                    className="p-3 rounded-2xl th-row border th-border flex flex-col items-start gap-1.5 text-start cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-xl bg-rose-500/12 text-rose-500 flex items-center justify-center">
                      <Heart className="w-4 h-4 fill-current" />
                    </span>
                    <span className="text-[13px] font-bold th-text truncate w-full">
                      {t.favoritesTitle}
                    </span>
                    <span className="text-[11.5px] th-muted tabular-nums">
                      <WesternDigits text={favoriteLinksCount} />
                    </span>
                  </button>
                )}

                {trashCount > 0 && onOpenTrash ? (
                  <button
                    type="button"
                    onClick={onOpenTrash}
                    className="p-3 rounded-2xl th-row border th-border flex flex-col items-start gap-1.5 text-start cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-xl th-pill flex items-center justify-center">
                      <Trash2 className="w-4 h-4 th-muted" />
                    </span>
                    <span className="text-[13px] font-bold th-text truncate w-full">{t.trashTitle}</span>
                    <span className="text-[11.5px] th-muted tabular-nums">
                      <WesternDigits text={trashCount} />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNewFolder}
                    className="p-3 rounded-2xl th-row border th-border border-dashed flex flex-col items-start gap-1.5 text-start cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center">
                      <FolderPlus className="w-4 h-4" />
                    </span>
                    <span className="text-[13px] font-bold th-text truncate w-full">
                      {t.newCollectionShort}
                    </span>
                    <span className="text-[11.5px] th-muted">+</span>
                  </button>
                )}
              </div>
            )}
          </div>
          )}

          {/* Horizontal "Continue Watching & Listening" Carousel */}
          {continueLinks.length > 0 && (
            <div className="space-y-2">
              <div className="px-3 sm:px-4 flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold th-text truncate">
                  {t.continueWatchingTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenFolder('continue')}
                  className="text-[12.5px] font-semibold th-accent-text whitespace-nowrap cursor-pointer"
                >
                  {t.openLink}
                </button>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar px-3 sm:px-4 pb-1 snap-x">
                {continueLinks.slice(0, 10).map((item) => {
                  const pct =
                    item.watchDurationSec && item.watchDurationSec > 0 && item.watchProgressSec
                      ? Math.min(100, Math.round((item.watchProgressSec / item.watchDurationSec) * 100))
                      : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onPlayContinueLink?.(item)}
                      className="w-[172px] shrink-0 snap-start rounded-2xl overflow-hidden th-row border th-border text-start cursor-pointer group"
                    >
                      <div className="relative aspect-video bg-neutral-900 overflow-hidden">
                        {item.img ? (
                          <img
                            src={item.img}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-neutral-800 to-neutral-700 flex items-center justify-center text-white">
                            <PlayCircle className="w-8 h-8 opacity-85" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <span className="w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 fill-current ms-0.5" />
                          </span>
                        </div>
                        {pct > 0 && (
                          <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/25">
                            <div
                              className="h-full"
                              style={{ width: `${pct}%`, background: 'var(--th-accent)' }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5">
                        <div className="text-[12.5px] font-semibold th-text line-clamp-1">
                          {item.title}
                        </div>
                        <div className="text-[11px] th-muted truncate mt-0.5 tabular-nums">
                          <WesternDigits text={pct > 0 ? `${pct}% · ` : ''} />
                          {extractDomain(item.url)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Collections Section Heading */}
          <div className="px-3 sm:px-4 pt-1 flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-bold th-text truncate">
              {t.yourCollectionsTitle}
              <span className="ms-1.5 text-[12.5px] font-normal th-muted tabular-nums">
                <WesternDigits text={folders.length} />
              </span>
            </h2>
            <button
              type="button"
              onClick={onOpenNewFolder}
              className="text-[12.5px] font-semibold th-accent-text inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{t.newCollectionShort}</span>
            </button>
          </div>
        </>
      )}

      {/* FOLDERS RENDERING */}
      <div
        className={
          isEditorial
            ? 'flex flex-col gap-3 px-3 sm:px-4'
            : isBento
              ? 'mc-card-grid grid grid-cols-2 gap-2.5 px-3 sm:px-4'
              : (isModern || isMobilis) && isGrid
                ? 'mc-card-grid grid grid-cols-2 gap-2.5 px-3 sm:px-4'
                : isClassic && isGrid
                  ? 'mc-card-grid grid grid-cols-2 gap-2.5 px-3 sm:px-4 pt-1'
                  : isMobilis
                    ? 'mc-list-stack flex flex-col gap-2.5 px-3 sm:px-4'
                    : 'mc-list-stack flex flex-col gap-0.5'
        }
      >
        {pageItems.map((entry, idx) => {
          /* CLASSIC SYSTEM SMART ROWS */
          if (entry.kind === 'all' || entry.kind === 'favorites' || entry.kind === 'continue' || entry.kind === 'trash') {
            const isFav = entry.kind === 'favorites';
            const isCont = entry.kind === 'continue';
            const isTrash = entry.kind === 'trash';
            const rowKey = `__${entry.kind}__`;
            const thumb = isFav
              ? latestFavoriteThumb
              : isCont
                ? latestContinueThumb
                : isTrash
                  ? ''
                  : latestGlobalThumb;
            const titleText = isFav
              ? t.favoritesTitle
              : isCont
                ? t.continueWatchingTitle
                : isTrash
                  ? t.trashTitle
                  : t.allSaved;
            const countVal = isFav
              ? favoriteLinksCount
              : isCont
                ? continueLinksCount
                : isTrash
                  ? trashCount
                  : totalLinksCount;
            const handleClick = () =>
              isTrash ? onOpenTrash?.() : onOpenFolder(entry.kind);
            const IconEl = isFav ? Heart : isCont ? Clock : isTrash ? Trash2 : Bookmark;
            const iconFillClass = isFav || entry.kind === 'all' ? 'fill-current' : '';
            const gradClass = isFav
              ? 'from-rose-600 to-pink-500'
              : isCont
                ? 'from-sky-700 to-indigo-600'
                : isTrash
                  ? 'from-neutral-600 to-neutral-500'
                  : 'from-neutral-800 to-neutral-600';
            const smartTabTint = isFav
              ? 'rgba(180, 120, 120, 0.34)'
              : isCont
                ? 'rgba(110, 130, 165, 0.34)'
                : undefined;
            const subtitleText = isTrash
              ? t.linksCount(countVal)
              : `${t.privateLabel} · ${t.linksCount(countVal)}`;

            if (isGrid) {
              return (
                <div
                  key={rowKey}
                  className="flex flex-col rounded-2xl border th-border overflow-hidden th-row h-full"
                >
                  <button
                    type="button"
                    onClick={handleClick}
                    className="w-full text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--th-ring)]"
                  >
                    {showThumb ? (
                      <div className="relative w-full aspect-video bg-neutral-100 overflow-hidden">
                        {thumb ? (
                          <img src={thumb} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className={`w-full h-full bg-gradient-to-br ${gradClass} flex items-center justify-center text-white`}>
                            <IconEl className={`w-6 h-6 ${iconFillClass}`} />
                          </div>
                        )}
                        <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center">
                          <IconEl className={`w-3 h-3 ${iconFillClass}`} />
                        </span>
                      </div>
                    ) : (
                      <div className="px-2.5 pt-2.5">
                        <span className="w-9 h-9 rounded-xl th-accent-soft flex items-center justify-center">
                          <IconEl className={`w-4 h-4 ${iconFillClass}`} />
                        </span>
                      </div>
                    )}
                  </button>
                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={handleClick}
                      dir={dir}
                      className={`block min-w-0 ${rowTextAlign} cursor-pointer rounded-lg`}
                    >
                      <div className="text-[14px] font-semibold th-text leading-snug line-clamp-2">
                        {titleText}
                      </div>
                    </button>
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <span className="text-[11.5px] th-muted tabular-nums truncate">
                        <WesternDigits text={t.linksCount(countVal)} />
                      </span>
                      <button
                        type="button"
                        onClick={handleClick}
                        aria-label={titleText}
                        className="w-7 h-7 -m-1 rounded-full flex items-center justify-center th-icon-btn cursor-pointer shrink-0"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={rowKey} dir={rowDir} className="flex items-center gap-3 py-2.5 sm:py-3 px-3.5 sm:px-4 th-row">
                <button
                  type="button"
                  onClick={handleClick}
                  className="flex-1 min-w-0 flex items-center gap-3.5 sm:gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)] rounded-xl"
                >
                  {showThumb ? (
                    <div className={`relative pt-1.5 ${thumbWidthClass} shrink-0`}>
                      <div
                        aria-hidden="true"
                        className="absolute top-0 inset-x-2.5 h-3.5 rounded-t-[10px]"
                        style={{
                          backgroundColor:
                            smartTabTint ||
                            'color-mix(in srgb, var(--th-text) 22%, var(--th-surface-solid))',
                        }}
                      />
                      <div className="relative z-10 aspect-video rounded-xl overflow-hidden bg-[color-mix(in_srgb,var(--th-text)_9%,var(--th-surface-solid))] shadow-sm">
                        {thumb ? (
                          <img src={thumb} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className={`w-full h-full bg-gradient-to-br ${gradClass} flex items-center justify-center text-white`}>
                            <IconEl className={`w-6 h-6 ${iconFillClass}`} />
                          </div>
                        )}
                        <span className="absolute bottom-1.5 end-1.5 w-6 h-6 sm:w-[26px] sm:h-[26px] rounded-full bg-black/72 text-white backdrop-blur-[2px] flex items-center justify-center shadow-sm">
                          <IconEl className={`w-3.5 h-3.5 ${iconFillClass}`} />
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="w-10 h-10 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
                      <IconEl className={`w-4 h-4 ${iconFillClass}`} />
                    </span>
                  )}
                  <div dir={dir} className={`flex-1 min-w-0 ${rowTextAlign}`}>
                    <div className="text-[15.5px] sm:text-[16.5px] font-bold th-text leading-snug line-clamp-2">
                      {titleText}
                    </div>
                    <div className="text-[12.5px] sm:text-[13px] th-muted mt-1 tabular-nums truncate">
                      <WesternDigits text={subtitleText} />
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleClick}
                  aria-label={titleText}
                  className={`w-9 h-9 ${moreBtnMargin} rounded-full flex items-center justify-center th-icon-btn transition-colors cursor-pointer shrink-0`}
                >
                  <MoreHorizontal className="w-[19px] h-[19px]" />
                </button>
              </div>
            );
          }

          /* USER FOLDERS */
          const folder = entry.folder;
          const isLocked = Boolean(folder.locked);
          const isUnlocked = Boolean(unlockedFolderIds?.has(folder.id));
          const hideCover = isLocked && !isUnlocked;
          const hasCustomCover = Boolean(folder.coverImg);
          const singleThumb = hideCover ? '' : folder.coverImg || folderThumbnails[folder.id];
          const collage = hideCover || isClassic || hasCustomCover ? [] : folderCollages[folder.id];
          const isPlaylist = Boolean(folder.sourcePlaylistUrl);
          const isDragging = dragId === folder.id;
          const isDragOver = dragOverId === folder.id;
          const dragRing = isDragOver ? 'ring-2 ring-[var(--th-accent)]' : '';

          if (isEditorial) {
            return (
              <div
                key={folder.id}
                draggable={Boolean(onReorderFolders)}
                onDragStart={(e) => handleDragStart(e, folder.id)}
                onDragOver={(e) => handleDragOver(e, folder.id)}
                onDrop={(e) => handleDrop(e, folder.id)}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
                className={`relative rounded-3xl overflow-hidden border th-border transition-opacity ${
                  isDragging ? 'opacity-50' : 'opacity-100'
                } ${dragRing}`}
              >
                <button
                  type="button"
                  onClick={() => onOpenFolder(folder.id)}
                  className="block w-full text-start cursor-pointer"
                >
                  <FolderCover
                    folder={folder}
                    singleThumb={singleThumb}
                    collage={collage}
                    locked={isLocked}
                    isPlaylist={isPlaylist}
                    aspectClass="aspect-[21/10]"
                    roundedClass="rounded-none"
                    showBadge={false}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-4 flex items-end justify-between gap-2 text-white">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[18px] font-bold leading-tight truncate">
                        <span>{folder.icon || '📁'}</span>
                        <span className="truncate">{folder.name}</span>
                      </div>
                      <div className="text-[12.5px] text-white/80 tabular-nums mt-0.5 flex items-center gap-1.5">
                        {isLocked && <Lock className="w-3 h-3" />}
                        {folder.pinned && <Pin className="w-3 h-3" />}
                        <WesternDigits text={t.linksCount(linkCountsByFolder[folder.id] || 0)} />
                      </div>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuFolder(folder)}
                  aria-label={t.collectionOptionsTitle}
                  className="absolute top-3 end-3 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
            );
          }

          if (isBento || isGrid) {
            const spanWide = isBento && idx === 0 && pageItems.length >= 3;
            return (
              <div
                key={folder.id}
                draggable={Boolean(onReorderFolders)}
                onDragStart={(e) => handleDragStart(e, folder.id)}
                onDragOver={(e) => handleDragOver(e, folder.id)}
                onDrop={(e) => handleDrop(e, folder.id)}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
                className={`flex flex-col rounded-2xl border th-border overflow-hidden th-row h-full transition-opacity ${
                  spanWide ? 'col-span-2' : ''
                } ${isDragging ? 'opacity-50' : 'opacity-100'} ${dragRing}`}
              >
                <button
                  type="button"
                  onClick={() => onOpenFolder(folder.id)}
                  className="w-full text-start cursor-pointer"
                >
                  {showThumb ? (
                    <FolderCover
                      folder={folder}
                      singleThumb={singleThumb}
                      collage={collage}
                      locked={isLocked}
                      isPlaylist={isPlaylist}
                      aspectClass={spanWide ? 'aspect-[21/9]' : 'aspect-video'}
                      roundedClass="rounded-none"
                    />
                  ) : (
                    <div className="px-2.5 pt-2.5">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-lg"
                        style={{ backgroundColor: `${folder.color}22` }}
                      >
                        {folder.icon || '📁'}
                      </span>
                    </div>
                  )}
                </button>
                <div className="p-2.5 flex-1 flex flex-col justify-between gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenFolder(folder.id)}
                    dir={dir}
                    className={`block min-w-0 ${rowTextAlign} cursor-pointer`}
                  >
                    <div className="text-[14px] font-semibold th-text leading-snug line-clamp-2">
                      {folder.name}
                    </div>
                  </button>
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    {renderFolderMeta(folder)}
                    <button
                      type="button"
                      onClick={() => setMenuFolder(folder)}
                      aria-label={t.collectionOptionsTitle}
                      className="w-7 h-7 -m-1 rounded-full flex items-center justify-center th-icon-btn cursor-pointer shrink-0"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          /* MOBILISCARE ELEVATED FOLDER CARD (LIST MODE) */
          if (isMobilis && !isGrid) {
            const countVal = linkCountsByFolder[folder.id] || 0;
            return (
              <SwipeableFolderRow
                key={folder.id}
                isRTL={isRTL}
                canDelete={folder.id !== 'gen'}
                pinned={folder.pinned}
                pinLabel={t.pinLabel}
                unpinLabel={t.unpinLabel}
                deleteLabel={t.delete}
                onSwipePin={onTogglePinFolder ? () => onTogglePinFolder(folder) : undefined}
                onSwipeDelete={() => onDeleteFolder(folder)}
              >
                <div
                  dir={rowDir}
                  draggable={Boolean(onReorderFolders)}
                  onDragStart={(e) => handleDragStart(e, folder.id)}
                  onDragOver={(e) => handleDragOver(e, folder.id)}
                  onDrop={(e) => handleDrop(e, folder.id)}
                  onDragEnd={() => {
                    setDragId(null);
                    setDragOverId(null);
                  }}
                  className={`mc-folder-card flex items-center gap-3 p-2.5 transition-opacity ${
                    isDragging ? 'opacity-50' : 'opacity-100'
                  } ${dragRing}`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenFolder(folder.id)}
                    className="flex-1 min-w-0 flex items-center gap-3 cursor-pointer rounded-xl"
                  >
                    {showThumb ? (
                      <div className="w-[82px] sm:w-[96px] shrink-0">
                        <FolderCover
                          folder={folder}
                          singleThumb={singleThumb}
                          collage={collage}
                          locked={isLocked}
                          isPlaylist={isPlaylist}
                          aspectClass="aspect-[4/3]"
                          roundedClass="rounded-2xl"
                        />
                      </div>
                    ) : (
                      <span
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0"
                        style={{ backgroundColor: `${folder.color}20` }}
                      >
                        {folder.icon || '📁'}
                      </span>
                    )}
                    <div dir={dir} className={`flex-1 min-w-0 ${rowTextAlign}`}>
                      <div className="text-[15px] font-bold th-text leading-snug line-clamp-2">
                        {folder.name}
                      </div>
                      <div className="flex items-center gap-2 mt-1 min-w-0">
                        <span className="mc-count-badge px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0">
                          <WesternDigits text={t.linksCount(countVal)} />
                        </span>
                        {isLocked && (
                          isUnlocked
                            ? <LockOpen className="w-3.5 h-3.5 shrink-0 th-accent-text" />
                            : <Lock className="w-3.5 h-3.5 shrink-0 th-muted" />
                        )}
                        {folder.pinned && <Pin className="w-3.5 h-3.5 shrink-0 th-accent-text" />}
                        {isPlaylist && <ListVideo className="w-3.5 h-3.5 shrink-0 th-accent-text" />}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuFolder(folder)}
                    aria-label={t.collectionOptionsTitle}
                    className="w-9 h-9 rounded-full flex items-center justify-center th-icon-btn cursor-pointer shrink-0 transition-colors"
                  >
                    <MoreHorizontal className="w-[18px] h-[18px]" />
                  </button>
                </div>
              </SwipeableFolderRow>
            );
          }

          /* YOUTUBE-STYLE STACKED PLAYLIST ROW (MODERN & CLASSIC LIST MODE) */
          const folderTabTint = `color-mix(in srgb, ${folder.color} 32%, color-mix(in srgb, var(--th-text) 20%, var(--th-surface-solid)))`;
          return (
            <SwipeableFolderRow
              key={folder.id}
              isRTL={isRTL}
              canDelete={folder.id !== 'gen'}
              pinned={folder.pinned}
              pinLabel={t.pinLabel}
              unpinLabel={t.unpinLabel}
              deleteLabel={t.delete}
              onSwipePin={onTogglePinFolder ? () => onTogglePinFolder(folder) : undefined}
              onSwipeDelete={() => onDeleteFolder(folder)}
            >
              <div
                dir={rowDir}
                draggable={Boolean(onReorderFolders)}
                onDragStart={(e) => handleDragStart(e, folder.id)}
                onDragOver={(e) => handleDragOver(e, folder.id)}
                onDrop={(e) => handleDrop(e, folder.id)}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
                className={`flex items-center gap-3 py-2.5 sm:py-3 px-3.5 sm:px-4 th-row transition-opacity ${
                  isDragging ? 'opacity-50' : 'opacity-100'
                } ${dragRing}`}
              >
                <button
                  type="button"
                  onClick={() => onOpenFolder(folder.id)}
                  className="flex-1 min-w-0 flex items-center gap-3.5 sm:gap-4 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)]"
                >
                  {showThumb ? (
                    <div className={`relative pt-1.5 ${thumbWidthClass} shrink-0`}>
                      <div
                        aria-hidden="true"
                        className="absolute top-0 inset-x-2.5 h-3.5 rounded-t-[10px] opacity-75"
                        style={{ backgroundColor: folderTabTint }}
                      />
                      <div className="relative z-10 shadow-sm rounded-xl">
                        <FolderCover
                          folder={folder}
                          singleThumb={singleThumb}
                          collage={[]}
                          locked={isLocked}
                          isPlaylist={true}
                          aspectClass="aspect-video"
                          roundedClass="rounded-xl"
                        />
                      </div>
                    </div>
                  ) : (
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                      style={{ backgroundColor: `${folder.color}22` }}
                    >
                      {folder.icon || '📁'}
                    </span>
                  )}
                  <div dir={dir} className={`flex-1 min-w-0 ${rowTextAlign}`}>
                    <div className="text-[15.5px] sm:text-[16.5px] font-bold th-text leading-snug line-clamp-2">
                      {folder.name}
                    </div>
                    {renderFolderMeta(folder)}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuFolder(folder)}
                  aria-label={t.collectionOptionsTitle}
                  className={`w-9 h-9 ${moreBtnMargin} rounded-full flex items-center justify-center th-icon-btn cursor-pointer shrink-0 transition-colors`}
                >
                  <MoreHorizontal className="w-[19px] h-[19px]" />
                </button>
              </div>
            </SwipeableFolderRow>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 mt-1 border-t th-border">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => {
              setPage((p) => Math.max(0, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[38px] px-3.5 rounded-full th-pill disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <PrevIcon className="w-4 h-4" />
            <span>{t.prev}</span>
          </button>

          <span className="text-[13px] font-medium th-muted tabular-nums">
            <WesternDigits
              text={t.paginationRange(
                start + 1,
                Math.min(start + pageSize, combinedItems.length),
                combinedItems.length
              )}
            />
          </span>

          <button
            type="button"
            disabled={page >= totalPages - 1}
            onClick={() => {
              setPage((p) => Math.min(totalPages - 1, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[38px] px-3.5 rounded-full th-pill disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <span>{t.next}</span>
            <NextIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Folder Options Bottom Sheet */}
      {menuFolder && (
        <div
          className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuFolder(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={t.collectionOptionsTitle}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm th-sheet rounded-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="pt-3 px-4 pb-3 border-b th-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-lg shrink-0">{menuFolder.icon || '📁'}</span>
                <h3 className="text-[15.5px] font-bold th-text truncate">{menuFolder.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setMenuFolder(null)}
                aria-label={t.close}
                className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-2 pb-3 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  const id = menuFolder.id;
                  setMenuFolder(null);
                  onOpenFolder(id);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
              >
                <FolderOpen className="w-[18px] h-[18px] th-accent-text shrink-0" />
                <span>{t.openCollection}</span>
              </button>

              {onReorderFolders && folders.length > 1 && (
                <div className="grid grid-cols-2 gap-1 px-1 py-0.5">
                  <button
                    type="button"
                    disabled={folders.findIndex((f) => f.id === menuFolder.id) <= 0}
                    onClick={() => {
                      moveFolderStep(menuFolder.id, -1);
                      setMenuFolder(null);
                    }}
                    className="min-h-[40px] px-3 rounded-xl th-pill disabled:opacity-40 flex items-center justify-center gap-1.5 text-[13px] font-semibold cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                    <span>{t.moveFolderUp}</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      folders.findIndex((f) => f.id === menuFolder.id) >= folders.length - 1
                    }
                    onClick={() => {
                      moveFolderStep(menuFolder.id, 1);
                      setMenuFolder(null);
                    }}
                    className="min-h-[40px] px-3 rounded-xl th-pill disabled:opacity-40 flex items-center justify-center gap-1.5 text-[13px] font-semibold cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                    <span>{t.moveFolderDown}</span>
                  </button>
                </div>
              )}

              {onTogglePinFolder && (
                <button
                  type="button"
                  onClick={() => {
                    const target = menuFolder;
                    setMenuFolder(null);
                    onTogglePinFolder(target);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  {menuFolder.pinned ? (
                    <PinOff className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  ) : (
                    <Pin className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  )}
                  <span>{menuFolder.pinned ? t.unpinLabel : t.pinLabel}</span>
                </button>
              )}

              {onToggleLockFolder && (
                <button
                  type="button"
                  onClick={() => {
                    const target = menuFolder;
                    setMenuFolder(null);
                    onToggleLockFolder(target);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  {menuFolder.locked ? (
                    <LockOpen className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  ) : (
                    <Lock className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  )}
                  <span>{menuFolder.locked ? t.unlockCollectionBtn : t.lockCollectionBtn}</span>
                </button>
              )}

              {onAddSubFolder && (
                <button
                  type="button"
                  onClick={() => {
                    const id = menuFolder.id;
                    setMenuFolder(null);
                    onAddSubFolder(id);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  <FolderPlus className="w-[18px] h-[18px] th-muted shrink-0" />
                  <span>{t.addSubCollection}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const target = menuFolder;
                  setMenuFolder(null);
                  onEditFolder(target);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
              >
                <Pencil className="w-[18px] h-[18px] th-muted shrink-0" />
                <span>{t.editCollection}</span>
              </button>

              {menuFolder.id !== 'gen' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = menuFolder;
                    setMenuFolder(null);
                    onDeleteFolder(target);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl hover:bg-rose-50 flex items-center gap-3 text-[14.5px] font-medium text-rose-600 cursor-pointer ${textAlign}`}
                >
                  <Trash2 className="w-[18px] h-[18px] shrink-0" />
                  <span>{t.deleteCollection}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {folders.length === 0 && !showAllRow && (
        <div className="px-6 py-12 text-center">
          <p className="text-[15px] th-muted mb-4">{t.noCollectionsYet}</p>
          <button
            type="button"
            onClick={onOpenNewFolder}
            className="min-h-[42px] px-5 rounded-full th-cta text-sm font-semibold cursor-pointer"
          >
            {t.createFirstCollection}
          </button>
        </div>
      )}
    </section>
  );
}
