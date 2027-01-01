import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Heart,
  LayoutGrid,
  List,
  ListPlus,
  ListVideo,
  Lock,
  LockOpen,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { LinkCard } from './LinkCard';
import { useI18n, WesternDigits } from '../lib/i18n';
import { THUMB_SIZE_CLASSES, usePreferences } from '../lib/preferences';
import { getLinkSource, SOURCE_ORDER, type LinkSourceId } from '../lib/sources';
import { detectVideoUrl } from '../lib/video';
import type { Folder, LinkItem, SortOrder } from '../types';

type QuickFilterId = 'all' | 'video' | 'audio' | 'unwatched' | 'watched';

interface CollectionDetailViewProps {
  folder: Folder | null;
  isAllView: boolean;
  isFavoritesView?: boolean;
  isContinueView?: boolean;
  breadcrumbs: Folder[];
  childFolders: Folder[];
  links: LinkItem[];
  folders: Folder[];
  folderMap: Record<string, Folder>;
  folderCounts: Record<string, number>;
  subFolderCounts: Record<string, number>;
  folderThumbnails: Record<string, string>;
  fallbackFolder: Folder;
  searchQuery: string;
  sortOrder: SortOrder;
  onSearchChange: (q: string) => void;
  onSortChange: (sort: SortOrder) => void;
  onBack: () => void;
  onOpenFolder: (folderId: string) => void;
  onAddSubFolder: (parentId: string) => void;
  onAddLink: () => void;
  onPasteShare: () => void;
  onEditFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
  onEditLink: (link: LinkItem) => void;
  onMoveLink: (link: LinkItem, targetFolderId: string) => void;
  onDeleteLink: (link: LinkItem) => void;
  onTogglePinFolder?: (folder: Folder) => void;
  onTogglePinLink?: (link: LinkItem) => void;
  onToggleWatchedLink?: (link: LinkItem) => void;
  onToggleFavoriteLink?: (link: LinkItem) => void;
  onToggleLockFolder?: (folder: Folder) => void;
  onRelockFolder?: (folder: Folder) => void;
  onRefreshLinkPreview?: (link: LinkItem) => Promise<void>;
  onPlayVideo?: (link: LinkItem, queue?: LinkItem[]) => void;
  onPreviewImage?: (link: LinkItem) => void;
  onSyncPlaylist?: (folder: Folder) => void;
  onAddMultipleLocalFiles?: () => void;
  onBulkMove?: (linkIds: string[], targetFolderId: string) => void;
  onBulkFavorite?: (linkIds: string[]) => void;
  onBulkWatched?: (linkIds: string[]) => void;
  onBulkAddTag?: (linkIds: string[], tag: string) => void;
  onBulkDelete?: (linkIds: string[]) => void;
  playQueueIds?: Set<string>;
  onToggleQueueLink?: (link: LinkItem) => void;
  onBulkAddToQueue?: (linkIds: string[]) => void;
  onOpenPlayQueue?: () => void;
}

export function CollectionDetailView({
  folder,
  isAllView,
  isFavoritesView = false,
  isContinueView = false,
  breadcrumbs,
  childFolders,
  links,
  folders,
  folderMap,
  folderCounts,
  subFolderCounts,
  folderThumbnails,
  fallbackFolder,
  searchQuery,
  sortOrder,
  onSearchChange,
  onSortChange,
  onBack,
  onOpenFolder,
  onAddSubFolder,
  onAddLink,
  onPasteShare,
  onEditFolder,
  onDeleteFolder,
  onEditLink,
  onMoveLink,
  onDeleteLink,
  onTogglePinFolder,
  onTogglePinLink,
  onToggleWatchedLink,
  onToggleFavoriteLink,
  onToggleLockFolder,
  onRelockFolder,
  onRefreshLinkPreview,
  onPlayVideo,
  onPreviewImage,
  onSyncPlaylist,
  onAddMultipleLocalFiles,
  onBulkMove,
  onBulkFavorite,
  onBulkWatched,
  onBulkAddTag,
  onBulkDelete,
  playQueueIds,
  onToggleQueueLink,
  onBulkAddToQueue,
  onOpenPlayQueue,
}: CollectionDetailViewProps) {
  const { t, dir, isRTL } = useI18n();
  const { prefs, setViewMode } = usePreferences();
  const title = isAllView
    ? t.allSaved
    : isFavoritesView
      ? t.favoritesTitle
      : isContinueView
        ? t.continueWatchingTitle
        : folder?.name || t.collectionFallback;
  const [searchOpen, setSearchOpen] = useState(Boolean(searchQuery));
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [subMenuFolder, setSubMenuFolder] = useState<Folder | null>(null);
  const [sourceFilter, setSourceFilter] = useState<LinkSourceId>('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilterId>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [page, setPage] = useState(0);

  const sourceLabels: Record<LinkSourceId, string> = {
    all: t.sourceAll,
    youtube: t.sourceYoutube,
    facebook: t.sourceFacebook,
    tiktok: t.sourceTiktok,
    instagram: t.sourceInstagram,
    local: t.filterLocal,
    images: t.filterImages,
    unwatched: t.filterUnwatched,
    other: t.sourceOther,
  };

  const sourceCounts = useMemo(() => {
    const counts: Partial<Record<Exclude<LinkSourceId, 'all'>, number>> = {};
    for (const l of links) {
      const src = getLinkSource(l.url);
      counts[src] = (counts[src] || 0) + 1;
    }
    return counts;
  }, [links]);

  const presentSources = useMemo(
    () => SOURCE_ORDER.filter((src) => (sourceCounts[src] || 0) > 0),
    [sourceCounts]
  );

  const showSourceChips = presentSources.length >= 2 || sourceFilter !== 'all';

  const tagCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of links) {
      if (Array.isArray(l.tags)) {
        for (const tg of l.tags) {
          const clean = tg.trim();
          if (clean) map[clean] = (map[clean] || 0) + 1;
        }
      }
    }
    return map;
  }, [links]);

  const presentTags = useMemo(
    () => Object.keys(tagCounts).sort((a, b) => (tagCounts[b] || 0) - (tagCounts[a] || 0)),
    [tagCounts]
  );

  const filteredBySourceLinks = useMemo(() => {
    let result = sourceFilter === 'all' ? links : links.filter((l) => getLinkSource(l.url) === sourceFilter);
    if (tagFilter !== 'all') {
      result = result.filter((l) => Array.isArray(l.tags) && l.tags.includes(tagFilter));
    }
    if (quickFilter !== 'all') {
      result = result.filter((l) => {
        const info = detectVideoUrl(l.url, {
          mediaType: l.mediaType,
          mediaMime: l.mediaMime,
          mediaFileName: l.mediaFileName,
        });
        if (quickFilter === 'video') return Boolean(info && info.kind !== 'local-audio');
        if (quickFilter === 'audio') return info?.kind === 'local-audio';
        if (quickFilter === 'unwatched') return Boolean(info) && !l.watched;
        if (quickFilter === 'watched') return Boolean(l.watched);
        return true;
      });
    }
    return result;
  }, [links, sourceFilter, quickFilter, tagFilter]);

  const playableQueueLinks = useMemo(() => {
    return filteredBySourceLinks.filter((l) =>
      Boolean(
        detectVideoUrl(l.url, {
          mediaType: l.mediaType,
          mediaMime: l.mediaMime,
          mediaFileName: l.mediaFileName,
        })
      )
    );
  }, [filteredBySourceLinks]);

  const quickFilterCounts = useMemo(() => {
    let video = 0;
    let audio = 0;
    let unwatched = 0;
    let watched = 0;
    for (const l of links) {
      const info = detectVideoUrl(l.url, {
        mediaType: l.mediaType,
        mediaMime: l.mediaMime,
        mediaFileName: l.mediaFileName,
      });
      if (info && info.kind !== 'local-audio') video += 1;
      if (info?.kind === 'local-audio') audio += 1;
      if (info && !l.watched) unwatched += 1;
      if (l.watched) watched += 1;
    }
    return { video, audio, unwatched, watched };
  }, [links]);

  const showQuickFilters =
    quickFilter !== 'all' ||
    quickFilterCounts.video > 0 ||
    quickFilterCounts.audio > 0 ||
    quickFilterCounts.watched > 0;

  const visibleChildFolders =
    isAllView ||
    isFavoritesView ||
    isContinueView ||
    sourceFilter !== 'all' ||
    quickFilter !== 'all' ||
    tagFilter !== 'all'
      ? []
      : childFolders;
  const combinedItems: Array<
    { kind: 'folder'; folder: Folder } | { kind: 'link'; link: LinkItem }
  > = [
    ...visibleChildFolders.map((sub) => ({ kind: 'folder' as const, folder: sub })),
    ...filteredBySourceLinks.map((link) => ({ kind: 'link' as const, link })),
  ];

  const pageSize =
    prefs.pageSize === 0 ? Math.max(1, combinedItems.length) : prefs.pageSize;
  const totalPages = Math.max(1, Math.ceil(combinedItems.length / pageSize));

  useEffect(() => {
    setSourceFilter('all');
    setQuickFilter('all');
    setTagFilter('all');
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, [folder?.id, isAllView, isFavoritesView, isContinueView]);

  useEffect(() => {
    setPage(0);
  }, [folder?.id, isAllView, isFavoritesView, isContinueView, searchQuery, sortOrder, sourceFilter, quickFilter, tagFilter]);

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
  const isGrid = prefs.viewMode === 'grid';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const CrumbSepIcon = isRTL ? ChevronLeft : ChevronRight;
  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;

  return (
    <section aria-label={title} className="min-h-screen th-page flex flex-col">
      {/* Clean top header bar */}
      <header className="sticky top-0 z-30 h-13 th-header">
        <div className="max-w-2xl mx-auto h-full px-2 sm:px-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label={t.back}
            className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <BackIcon className="w-5 h-5" />
          </button>

          {selectionMode ? (
            <>
              <div className="flex-1 min-w-0 text-[16px] font-bold truncate tabular-nums">
                <WesternDigits text={t.selectedCount(selectedIds.size)} />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (selectedIds.size === filteredBySourceLinks.length && filteredBySourceLinks.length > 0) {
                    setSelectedIds(new Set());
                  } else {
                    setSelectedIds(new Set(filteredBySourceLinks.map((l) => l.id)));
                  }
                }}
                className="min-h-[34px] px-2.5 rounded-full th-header-btn text-[12.5px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                {t.selectAllBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectionMode(false);
                  setSelectedIds(new Set());
                }}
                aria-label={t.exitSelectMode}
                className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </>
          ) : (
            <>
              <h1 className="flex-1 min-w-0 text-[18px] font-bold truncate">
                {title}
              </h1>

              {onOpenPlayQueue && playQueueIds && playQueueIds.size > 0 && (
                <button
                  type="button"
                  onClick={onOpenPlayQueue}
                  aria-label={t.openQueueAria(playQueueIds.size)}
                  title={t.playQueueTitle}
                  className="relative w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <ListVideo className="w-[18px] h-[18px]" />
                  <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none flex items-center justify-center tabular-nums">
                    <WesternDigits text={playQueueIds.size} />
                  </span>
                </button>
              )}

              {links.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectionMode(true)}
                  aria-label={t.selectModeBtn}
                  title={t.selectModeBtn}
                  className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <CheckSquare className="w-[18px] h-[18px]" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setSearchOpen((prev) => !prev)}
                aria-label={t.searchInCollectionAria}
                className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => setHeaderMenuOpen(true)}
                aria-label={t.collectionOptionsTitle}
                className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <MoreVertical className="w-[18px] h-[18px]" />
              </button>
            </>
          )}
        </div>
      </header>

      <div className="flex-1 max-w-2xl w-full mx-auto">
        {/* Breadcrumb when inside a nested sub-collection */}
        {!isAllView && !isFavoritesView && !isContinueView && breadcrumbs.length > 1 && (
          <nav
            aria-label={t.collectionPathAria}
            className="px-4 pt-2 pb-1 flex items-center flex-wrap gap-1 text-[13px] th-muted"
          >
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={crumb.id} className="inline-flex items-center gap-1 min-w-0">
                  {idx > 0 && <CrumbSepIcon className="w-3.5 h-3.5 th-muted shrink-0" />}
                  {isLast ? (
                    <span className="th-text font-semibold truncate">{crumb.name}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenFolder(crumb.id)}
                      className="hover:opacity-80 transition-opacity cursor-pointer truncate"
                    >
                      {crumb.name}
                    </button>
                  )}
                </span>
              );
            })}
          </nav>
        )}

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="px-3 sm:px-4 pt-2 pb-1.5 flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className={`w-4 h-4 th-muted absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                  isRTL ? 'right-3.5' : 'left-3.5'
                }`}
              />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.searchInCollectionPlaceholder(title)}
                aria-label={t.searchInCollectionAria}
                className="w-full h-10 pr-10 pl-10 rounded-full th-input border border-transparent text-[15px] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label={t.clearSearch}
                  className={`absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center th-muted hover:bg-black/10 cursor-pointer ${
                    isRTL ? 'left-1.5' : 'right-1.5'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Action bar: Play All + Sync Playlist */}
        {((onPlayVideo && playableQueueLinks.length >= 2) ||
          (folder?.sourcePlaylistUrl && onSyncPlaylist)) && (
          <div className="px-3 sm:px-4 pt-2 pb-1 flex items-center gap-2 overflow-x-auto">
            {onPlayVideo && playableQueueLinks.length >= 2 && (
              <button
                type="button"
                onClick={() => onPlayVideo(playableQueueLinks[0], playableQueueLinks)}
                className="min-h-[38px] px-4 rounded-full th-cta text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>{t.playAllBtn}</span>
                <span className="text-[11.5px] opacity-85 tabular-nums">
                  (<WesternDigits text={playableQueueLinks.length} />)
                </span>
              </button>
            )}
            {folder?.sourcePlaylistUrl && onSyncPlaylist && (
              <button
                type="button"
                onClick={() => onSyncPlaylist(folder)}
                className="min-h-[38px] px-3.5 rounded-full th-pill text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 th-accent-text shrink-0" />
                <span>{t.syncPlaylistBtn}</span>
              </button>
            )}
          </div>
        )}

        {/* Quick media/watch filter chips */}
        {showQuickFilters && (
          <div className="px-3 sm:px-4 pt-1.5 pb-1 flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'all', label: t.filterAll, count: links.length, show: true },
                { id: 'video', label: t.filterVideo, count: quickFilterCounts.video, show: quickFilterCounts.video > 0 },
                { id: 'audio', label: t.filterAudio, count: quickFilterCounts.audio, show: quickFilterCounts.audio > 0 },
                { id: 'unwatched', label: t.filterUnwatched, count: quickFilterCounts.unwatched, show: quickFilterCounts.watched > 0 && quickFilterCounts.unwatched > 0 },
                { id: 'watched', label: t.filterWatched, count: quickFilterCounts.watched, show: quickFilterCounts.watched > 0 },
              ] as Array<{ id: QuickFilterId; label: string; count: number; show: boolean }>
            )
              .filter((c) => c.show || quickFilter === c.id)
              .map((chip) => {
                const active = quickFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setQuickFilter(chip.id)}
                    aria-pressed={active}
                    className={`min-h-[32px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active ? 'th-cta' : 'th-pill'
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span className={`text-[11px] tabular-nums ${active ? 'opacity-85' : 'th-muted'}`}>
                      <WesternDigits text={chip.count} />
                    </span>
                  </button>
                );
              })}
          </div>
        )}

        {/* Quick source filter chips */}
        {showSourceChips && (
          <div className="px-3 sm:px-4 pt-1 pb-1 flex items-center gap-1.5 overflow-x-auto">
            {(['all', ...presentSources] as LinkSourceId[]).map((src) => {
              const active = sourceFilter === src;
              const count = src === 'all' ? links.length : sourceCounts[src] || 0;
              return (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  aria-pressed={active}
                  className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active ? 'th-cta' : 'th-pill'
                  }`}
                >
                  <span>{sourceLabels[src]}</span>
                  <span className={`text-[11px] tabular-nums ${active ? 'opacity-85' : 'th-muted'}`}>
                    <WesternDigits text={count} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Tag filter chips */}
        {(presentTags.length > 0 || tagFilter !== 'all') && (
          <div className="px-3 sm:px-4 pt-1 pb-1 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTagFilter('all')}
              aria-pressed={tagFilter === 'all'}
              className={`min-h-[30px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tagFilter === 'all' ? 'th-cta' : 'th-pill'
              }`}
            >
              <Tag className="w-3 h-3 shrink-0" />
              <span>{t.filterByTagAll}</span>
            </button>
            {presentTags.map((tg) => {
              const active = tagFilter === tg;
              return (
                <button
                  key={tg}
                  type="button"
                  onClick={() => setTagFilter(active ? 'all' : tg)}
                  aria-pressed={active}
                  className={`min-h-[30px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active ? 'th-cta' : 'th-pill'
                  }`}
                >
                  <span>#{tg}</span>
                  <span className={`text-[10.5px] tabular-nums ${active ? 'opacity-85' : 'th-muted'}`}>
                    <WesternDigits text={tagCounts[tg] || 0} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Items List / Grid (sub-collections + links) */}
        {combinedItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="w-14 h-14 rounded-full th-pill th-muted flex items-center justify-center mx-auto mb-4">
              {isFavoritesView ? (
                <Heart className="w-7 h-7 text-rose-500 fill-rose-500/25" />
              ) : isContinueView ? (
                <PlayCircle className="w-7 h-7 text-amber-500" />
              ) : (
                <FolderOpen className="w-7 h-7" />
              )}
            </div>
            <h2 className="text-[18px] font-bold th-text mb-1.5">
              {searchQuery || sourceFilter !== 'all' || quickFilter !== 'all' || tagFilter !== 'all'
                ? t.emptySearchTitle
                : isFavoritesView
                  ? t.favoriteEmptyTitle
                  : isContinueView
                    ? t.continueWatchingTitle
                    : t.emptyCollectionTitle}
            </h2>
            <p className="text-[14px] th-muted max-w-sm mx-auto mb-5 leading-relaxed">
              {searchQuery || sourceFilter !== 'all' || quickFilter !== 'all' || tagFilter !== 'all'
                ? t.emptySearchDesc
                : isFavoritesView
                  ? t.favoriteEmptyDesc
                  : isContinueView
                    ? t.continueWatchingEmpty
                    : t.emptyCollectionDesc}
            </p>
            <div className="flex items-center justify-center flex-wrap gap-2.5">
              {searchQuery || sourceFilter !== 'all' || quickFilter !== 'all' || tagFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    setSourceFilter('all');
                    setQuickFilter('all');
                    setTagFilter('all');
                  }}
                  className="min-h-[42px] px-5 rounded-full th-pill text-sm font-semibold cursor-pointer"
                >
                  {t.clearSearch}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onAddLink}
                    className="min-h-[42px] px-5 rounded-full th-cta text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.saveLinkShort}</span>
                  </button>
                  {folder && (
                    <button
                      type="button"
                      onClick={() => onAddSubFolder(folder.id)}
                      className="min-h-[42px] px-5 rounded-full th-pill text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderPlus className="w-4 h-4" />
                      <span>{t.subCollectionBtn}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className={isGrid ? 'mc-card-grid grid grid-cols-2 gap-2.5 px-3 sm:px-4 pt-1.5' : 'mc-list-stack flex flex-col pt-1'}>
            {pageItems.map((entry) => {
              if (entry.kind === 'folder') {
                const sub = entry.folder;
                const subCount = folderCounts[sub.id] || 0;
                const grandChildCount = subFolderCounts[sub.id] || 0;
                const subThumb = folderThumbnails[sub.id];

                if (isGrid) {
                  return (
                    <div
                      key={`sub-${sub.id}`}
                      className="flex flex-col rounded-2xl border th-border overflow-hidden th-row h-full"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenFolder(sub.id)}
                        className="w-full text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--th-ring)]"
                      >
                        {showThumb ? (
                          <div className="relative w-full aspect-video bg-neutral-100 overflow-hidden">
                            {subThumb ? (
                              <img
                                src={subThumb}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center text-3xl"
                                style={{
                                  background: `linear-gradient(135deg, ${sub.color}30, ${sub.color}12 85%)`,
                                }}
                                aria-hidden="true"
                              >
                                {sub.icon || '📁'}
                              </div>
                            )}
                            {sub.pinned && (
                              <span
                                className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center pointer-events-none"
                                aria-label={t.pinnedBadge}
                              >
                                <Pin className="w-3 h-3 fill-current" />
                              </span>
                            )}
                            <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center">
                              <ListVideo className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        ) : (
                          <div className="px-2.5 pt-2.5 flex items-center justify-between gap-2">
                            <span
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-lg"
                              style={{ backgroundColor: `${sub.color}22` }}
                              aria-hidden="true"
                            >
                              {sub.icon || '📁'}
                            </span>
                            {sub.pinned && (
                              <Pin
                                className="w-3.5 h-3.5 th-accent-text fill-current shrink-0"
                                aria-label={t.pinnedBadge}
                              />
                            )}
                          </div>
                        )}
                      </button>

                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenFolder(sub.id)}
                          dir={dir}
                          className={`block min-w-0 ${rowTextAlign} cursor-pointer rounded-lg`}
                        >
                          <div className="text-[14px] font-semibold th-text leading-snug line-clamp-2 break-words">
                            {sub.name}
                          </div>
                        </button>
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <span className="text-[11.5px] th-muted tabular-nums truncate">
                            <WesternDigits
                              text={`${grandChildCount > 0 ? `${t.folderCount(grandChildCount)} · ` : ''}${t.linksCount(subCount)}`}
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => setSubMenuFolder(sub)}
                            aria-label={t.folderOptionsAria(sub.name)}
                            className="w-7 h-7 -m-1 rounded-full flex items-center justify-center th-icon-btn transition-colors cursor-pointer shrink-0"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={`sub-${sub.id}`}
                    dir={rowDir}
                    className="flex items-center gap-3 py-2.5 px-3 sm:px-4 th-row"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenFolder(sub.id)}
                      className="flex-1 min-w-0 flex items-center gap-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-ring)] rounded-xl"
                    >
                      {showThumb ? (
                        <div className={`relative ${thumbWidthClass} shrink-0`}>
                          <div
                            className="h-1.5 w-[86%] mx-auto rounded-t-md -mb-0.5"
                            style={{ backgroundColor: subThumb ? '#d4d4d8' : `${sub.color}55` }}
                          />
                          <div className="relative aspect-video rounded-xl overflow-hidden bg-neutral-100">
                            {subThumb ? (
                              <img
                                src={subThumb}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center text-2xl"
                                style={{
                                  background: `linear-gradient(135deg, ${sub.color}30, ${sub.color}12 85%)`,
                                }}
                                aria-hidden="true"
                              >
                                {sub.icon || '📁'}
                              </div>
                            )}
                            <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center">
                              <ListVideo className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      ) : (
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                          style={{ backgroundColor: `${sub.color}22` }}
                          aria-hidden="true"
                        >
                          {sub.icon || '📁'}
                        </span>
                      )}

                      <div dir={dir} className={`flex-1 min-w-0 ${rowTextAlign}`}>
                        <div className="text-[16px] sm:text-[17px] font-semibold th-text leading-snug line-clamp-2 break-words flex items-center gap-1.5">
                          {sub.pinned && (
                            <Pin
                              className="w-3.5 h-3.5 th-accent-text fill-current shrink-0"
                              aria-label={t.pinnedBadge}
                            />
                          )}
                          <span className="min-w-0 truncate">{sub.name}</span>
                        </div>
                        <div className="text-[13px] th-muted mt-1 tabular-nums">
                          <WesternDigits
                            text={`${t.privateLabel} · ${t.subLabel}${grandChildCount > 0 ? ` · ${t.folderCount(grandChildCount)}` : ''} · ${t.linksCount(subCount)}`}
                          />
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubMenuFolder(sub)}
                      aria-label={t.folderOptionsAria(sub.name)}
                      className={`w-8 h-8 ${moreBtnMargin} rounded-full flex items-center justify-center th-icon-btn transition-colors cursor-pointer shrink-0`}
                    >
                      <MoreHorizontal className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                );
              }

              return (
                <LinkCard
                  key={entry.link.id}
                  link={entry.link}
                  folder={folderMap[entry.link.folderId] || fallbackFolder}
                  folders={folders}
                  showFolderName={isAllView || isFavoritesView || isContinueView}
                  layout={isGrid ? 'grid' : 'list'}
                  onEdit={onEditLink}
                  onMove={onMoveLink}
                  onDelete={onDeleteLink}
                  onTogglePin={onTogglePinLink}
                  onToggleWatched={onToggleWatchedLink}
                  onToggleFavorite={onToggleFavoriteLink}
                  onRefreshPreview={onRefreshLinkPreview}
                  onTagClick={(tg) => setTagFilter(tg)}
                  inQueue={Boolean(playQueueIds?.has(entry.link.id))}
                  onToggleQueue={onToggleQueueLink}
                  selectionMode={selectionMode}
                  selected={selectedIds.has(entry.link.id)}
                  onToggleSelect={(item) => {
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      return next;
                    });
                  }}
                  onPreviewImage={onPreviewImage}
                  onPlayVideo={
                    onPlayVideo
                      ? (item) =>
                          onPlayVideo(
                            item,
                            playableQueueLinks.length >= 2 ? playableQueueLinks : undefined
                          )
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}

        {/* Sticky Multi-select Bulk Actions Bar */}
        {selectionMode && selectedIds.size > 0 && (
          <div className="fixed bottom-4 inset-x-3 z-40 max-w-xl mx-auto">
            <div className="th-sheet rounded-2xl shadow-2xl border th-border px-2 py-2 flex items-center justify-around gap-1">
              {onBulkMove && (
                <button
                  type="button"
                  onClick={() => setBulkMoveOpen(true)}
                  className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl th-sheet-item cursor-pointer min-w-0"
                >
                  <FolderInput className="w-4 h-4 th-accent-text" />
                  <span className="text-[11px] font-semibold truncate">{t.bulkMoveBtn}</span>
                </button>
              )}
              {onBulkFavorite && (
                <button
                  type="button"
                  onClick={() => {
                    onBulkFavorite(Array.from(selectedIds));
                    setSelectionMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl th-sheet-item cursor-pointer min-w-0"
                >
                  <Heart className="w-4 h-4 text-rose-500" />
                  <span className="text-[11px] font-semibold truncate">{t.bulkFavoriteBtn}</span>
                </button>
              )}
              {onBulkWatched && (
                <button
                  type="button"
                  onClick={() => {
                    onBulkWatched(Array.from(selectedIds));
                    setSelectionMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl th-sheet-item cursor-pointer min-w-0"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-[11px] font-semibold truncate">{t.bulkWatchedBtn}</span>
                </button>
              )}
              {onBulkAddToQueue && (
                <button
                  type="button"
                  onClick={() => {
                    onBulkAddToQueue(Array.from(selectedIds));
                    setSelectionMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl th-sheet-item cursor-pointer min-w-0"
                >
                  <ListPlus className="w-4 h-4 th-accent-text" />
                  <span className="text-[11px] font-semibold truncate">{t.bulkQueueBtn}</span>
                </button>
              )}
              {onBulkAddTag && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkTagInput('');
                    setBulkTagOpen(true);
                  }}
                  className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl th-sheet-item cursor-pointer min-w-0"
                >
                  <Tag className="w-4 h-4 th-accent-text" />
                  <span className="text-[11px] font-semibold truncate">{t.bulkTagBtn}</span>
                </button>
              )}
              {onBulkDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onBulkDelete(Array.from(selectedIds));
                    setSelectionMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl hover:bg-rose-50 text-rose-600 cursor-pointer min-w-0"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="text-[11px] font-semibold truncate">{t.bulkDeleteBtn}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bulk Move Modal */}
        {bulkMoveOpen && onBulkMove && (
          <div
            className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-6 sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setBulkMoveOpen(false);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full sm:max-w-sm th-sheet rounded-3xl sm:rounded-2xl p-4 shadow-2xl max-h-[75vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[16px] font-bold th-text truncate">{t.bulkMoveTitle}</h2>
                <button
                  type="button"
                  onClick={() => setBulkMoveOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1">
                {folders.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => {
                      onBulkMove(Array.from(selectedIds), target.id);
                      setBulkMoveOpen(false);
                      setSelectionMode(false);
                      setSelectedIds(new Set());
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl th-sheet-item flex items-center gap-2.5 text-[14px] font-semibold cursor-pointer text-start"
                  >
                    <span className="text-base shrink-0">{target.icon || '📁'}</span>
                    <span className="truncate">{target.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Bulk Tag Modal */}
        {bulkTagOpen && onBulkAddTag && (
          <div
            className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-6 sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setBulkTagOpen(false);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full sm:max-w-sm th-sheet rounded-3xl sm:rounded-2xl p-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[16px] font-bold th-text truncate">{t.bulkTagTitle}</h2>
                <button
                  type="button"
                  onClick={() => setBulkTagOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = bulkTagInput.replace(/,/g, '').trim();
                  if (!clean) return;
                  onBulkAddTag(Array.from(selectedIds), clean);
                  setBulkTagOpen(false);
                  setSelectionMode(false);
                  setSelectedIds(new Set());
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={bulkTagInput}
                  onChange={(e) => setBulkTagInput(e.target.value)}
                  placeholder={t.tagsPlaceholder}
                  className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl th-input border border-transparent text-[14px] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!bulkTagInput.trim()}
                  className="min-h-[42px] px-4 rounded-xl th-cta disabled:opacity-45 text-[14px] font-semibold cursor-pointer shrink-0"
                >
                  {t.addTagBtn}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Pagination (strictly max 7 items visible per list page) */}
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
      </div>

      {/* Collection Header Options Bottom Sheet */}
      {headerMenuOpen && (
        <div
          className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHeaderMenuOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={t.collectionOptionsTitle}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm th-sheet rounded-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="pt-3 px-4 pb-3 border-b th-border flex items-center justify-between gap-2">
              <h3 className="text-[15.5px] font-bold th-text truncate">{title}</h3>
              <button
                type="button"
                onClick={() => setHeaderMenuOpen(false)}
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
                  setHeaderMenuOpen(false);
                  onAddLink();
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
              >
                <Plus className="w-[18px] h-[18px] th-accent-text shrink-0" />
                <span>{t.saveNewLink}</span>
              </button>

              {folder && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onAddSubFolder(folder.id);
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
                  setHeaderMenuOpen(false);
                  onPasteShare();
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
              >
                <Share2 className="w-[18px] h-[18px] th-muted shrink-0" />
                <span>{t.pasteShare}</span>
              </button>

              {onAddMultipleLocalFiles && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onAddMultipleLocalFiles();
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  <FilePlus2 className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  <span>{t.addMultipleFilesBtn}</span>
                </button>
              )}

              {folder?.sourcePlaylistUrl && onSyncPlaylist && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onSyncPlaylist(folder);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  <RefreshCw className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  <span>{t.syncPlaylistBtn}</span>
                </button>
              )}

              <div className="px-3 py-2 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2.5 text-[14.5px] font-medium th-text">
                  <ArrowUpDown className="w-[18px] h-[18px] th-muted shrink-0" />
                  <span>{t.sortLabel}</span>
                </span>
                <select
                  value={sortOrder}
                  onChange={(e) => {
                    onSortChange(e.target.value as SortOrder);
                    setHeaderMenuOpen(false);
                  }}
                  aria-label={t.sortAria}
                  className="h-9 px-3 rounded-lg th-pill text-sm font-medium cursor-pointer"
                >
                  <option value="newest">{t.sortNewest}</option>
                  <option value="oldest">{t.sortOldest}</option>
                  <option value="title">{t.sortTitle}</option>
                </select>
              </div>

              <div className="px-3 py-2 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2.5 text-[14.5px] font-medium th-text">
                  {isGrid ? (
                    <LayoutGrid className="w-[18px] h-[18px] th-muted shrink-0" />
                  ) : (
                    <List className="w-[18px] h-[18px] th-muted shrink-0" />
                  )}
                  <span>{t.viewModeLabel}</span>
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('list');
                      setHeaderMenuOpen(false);
                    }}
                    aria-pressed={!isGrid}
                    className={`h-8 px-2.5 rounded-lg text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      !isGrid ? 'th-cta' : 'th-pill'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>{t.viewListLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('grid');
                      setHeaderMenuOpen(false);
                    }}
                    aria-pressed={isGrid}
                    className={`h-8 px-2.5 rounded-lg text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      isGrid ? 'th-cta' : 'th-pill'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>{t.viewGridLabel}</span>
                  </button>
                </div>
              </div>

              {folder && onTogglePinFolder && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onTogglePinFolder(folder);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  {folder.pinned ? (
                    <PinOff className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  ) : (
                    <Pin className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  )}
                  <span>{folder.pinned ? t.unpinLabel : t.pinLabel}</span>
                </button>
              )}

              {folder && folder.locked && onRelockFolder && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onRelockFolder(folder);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  <Lock className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  <span>{t.relockCollectionBtn}</span>
                </button>
              )}

              {folder && onToggleLockFolder && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onToggleLockFolder(folder);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  {folder.locked ? (
                    <LockOpen className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  ) : (
                    <Lock className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  )}
                  <span>{folder.locked ? t.unlockCollectionBtn : t.lockCollectionBtn}</span>
                </button>
              )}

              {folder && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      onEditFolder(folder);
                    }}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                  >
                    <Pencil className="w-[18px] h-[18px] th-muted shrink-0" />
                    <span>{t.editCollection}</span>
                  </button>

                  {folder.id !== 'gen' && (
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        onDeleteFolder(folder);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl hover:bg-rose-50 flex items-center gap-3 text-[14.5px] font-medium text-rose-600 cursor-pointer ${textAlign}`}
                    >
                      <Trash2 className="w-[18px] h-[18px] shrink-0" />
                      <span>{t.deleteCollection}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sub-collection Options Bottom Sheet */}
      {subMenuFolder && (
        <div
          className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSubMenuFolder(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={t.subCollectionOptionsTitle}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm th-sheet rounded-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="pt-3 px-4 pb-3 border-b th-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-lg shrink-0">{subMenuFolder.icon || '📁'}</span>
                <h3 className="text-[15.5px] font-bold th-text truncate">
                  {subMenuFolder.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSubMenuFolder(null)}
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
                  const id = subMenuFolder.id;
                  setSubMenuFolder(null);
                  onOpenFolder(id);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
              >
                <FolderOpen className="w-[18px] h-[18px] th-accent-text shrink-0" />
                <span>{t.openCollection}</span>
              </button>
              {onTogglePinFolder && (
                <button
                  type="button"
                  onClick={() => {
                    const target = subMenuFolder;
                    setSubMenuFolder(null);
                    onTogglePinFolder(target);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
                >
                  {subMenuFolder.pinned ? (
                    <PinOff className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  ) : (
                    <Pin className="w-[18px] h-[18px] th-accent-text shrink-0" />
                  )}
                  <span>{subMenuFolder.pinned ? t.unpinLabel : t.pinLabel}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const id = subMenuFolder.id;
                  setSubMenuFolder(null);
                  onAddSubFolder(id);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
              >
                <FolderPlus className="w-[18px] h-[18px] th-muted shrink-0" />
                <span>{t.addSubCollection}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = subMenuFolder;
                  setSubMenuFolder(null);
                  onEditFolder(target);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl th-sheet-item flex items-center gap-3 text-[14.5px] font-medium cursor-pointer ${textAlign}`}
              >
                <Pencil className="w-[18px] h-[18px] th-muted shrink-0" />
                <span>{t.editCollection}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = subMenuFolder;
                  setSubMenuFolder(null);
                  onDeleteFolder(target);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl hover:bg-rose-50 flex items-center gap-3 text-[14.5px] font-medium text-rose-600 cursor-pointer ${textAlign}`}
              >
                <Trash2 className="w-[18px] h-[18px] shrink-0" />
                <span>{t.deleteCollection}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
