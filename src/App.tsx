import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  FolderPlus,
  ListVideo,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Shuffle,
  X,
} from 'lucide-react';
import { AppLockScreen } from './components/AppLockScreen';
import { BottomNavBar } from './components/BottomNavBar';
import { FrostEdgeOverlay } from './components/FrostEdgeOverlay';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { RandomLinkModal } from './components/RandomLinkModal';
import { BackupModal } from './components/BackupModal';
import { BrokenLinksModal } from './components/BrokenLinksModal';
import { CollectionDetailView } from './components/CollectionDetailView';
import { CollectionsHome } from './components/CollectionsHome';
import { ConfirmModal } from './components/ConfirmModal';
import { FolderModal } from './components/FolderModal';
import { LinkCard } from './components/LinkCard';
import { LinkModal } from './components/LinkModal';
import { LockModal, type LockModalMode } from './components/LockModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlaylistImportModal } from './components/PlaylistImportModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PlayQueueModal } from './components/PlayQueueModal';
import { QrCodeModal } from './components/QrCodeModal';
import { ShareTargetSheet, type SharePayload } from './components/ShareTargetSheet';
import { TrashModal } from './components/TrashModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import {
  consumePendingShare,
  deleteFolderFromDB,
  deleteLinkFromDB,
  deleteLocalMediaBlob,
  extractDomain,
  extractVideoThumbnailFromFile,
  fetchLinkPreview,
  getDescendantFolderIds,
  getFolderBreadcrumb,
  getLocalMediaIdFromUrl,
  importBackupData,
  isLocalMediaUrl,
  loadInitialData,
  normalizeUrl,
  pickNativeLocalMediaMultiple,
  putFolder,
  putLink,
  saveLocalMediaBlob,
  stripTrackingParams,
} from './lib/db';
import { useI18n, WesternDigits } from './lib/i18n';
import {
  canUseNativeDeviceAuth,
  hasAppPin,
  hasFolderCustomPassword,
  isAppLockActive,
} from './lib/lock';
import { usePreferences } from './lib/preferences';
import { isBackupReminderDue, snoozeBackupReminder } from './lib/backupExport';
import { isDirectImageUrl } from './lib/imageThumb';
import { getLinkSource, HOME_FILTER_ORDER, SOURCE_ORDER, type LinkSourceId } from './lib/sources';
import { canUseInternalPlayer, detectVideoUrl, tryOpenInOriginalApp } from './lib/video';
import type { YouTubePlaylistVideoItem } from './lib/youtubePlaylist';
import type { BackupPayload, Folder, LinkItem, MediaTimestamp, SortOrder } from './types';

interface UndoPayload {
  kind: 'link' | 'folder';
  deletedLink?: LinkItem;
  deletedFolder?: Folder;
  movedLinks?: LinkItem[];
  movedChildFolders?: Folder[];
}

export default function App() {
  const { t, lang, isRTL } = useI18n();
  const { prefs } = usePreferences();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [trashedFolders, setTrashedFolders] = useState<Folder[]>([]);
  const [trashedLinks, setTrashedLinks] = useState<LinkItem[]>([]);
  const [trashModalOpen, setTrashModalOpen] = useState(false);
  const [brokenLinksModalOpen, setBrokenLinksModalOpen] = useState(false);
  const [playQueueModalOpen, setPlayQueueModalOpen] = useState(false);
  const [playQueueOrder, setPlayQueueOrder] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('sharelink_play_queue_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((id): id is string => typeof id === 'string');
        }
      }
    } catch {
      // Ignore storage access errors
    }
    return [];
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // null = Collections Home view; 'all' = All Saved links view; folder.id = single collection view
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [homeSearch, setHomeSearch] = useState('');
  const [homeSearchOpen, setHomeSearchOpen] = useState(false);
  const [homeSourceFilter, setHomeSourceFilter] = useState<LinkSourceId>('all');
  const [activeHomeChip, setActiveHomeChip] = useState<LinkSourceId>('all');
  const [homeSearchPage, setHomeSearchPage] = useState(0);
  const [detailSearch, setDetailSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>(prefs.defaultSort);
  const [lightboxLink, setLightboxLink] = useState<LinkItem | null>(null);
  const [qrLink, setQrLink] = useState<LinkItem | null>(null);
  const [randomLink, setRandomLink] = useState<LinkItem | null>(null);
  const [clipboardOfferUrl, setClipboardOfferUrl] = useState('');

  useEffect(() => {
    setSortOrder(prefs.defaultSort);
  }, [prefs.defaultSort]);

  useEffect(() => {
    setHomeSearchPage(0);
    if (!homeSearch.trim()) {
      setHomeSourceFilter('all');
    }
  }, [homeSearch]);

  useEffect(() => {
    setHomeSearchPage(0);
  }, [homeSourceFilter]);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<LinkItem | null>(null);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [folderModalParentId, setFolderModalParentId] = useState<string | null>(null);

  const [backupModalOpen, setBackupModalOpen] = useState(false);

  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [activeVideoLink, setActiveVideoLink] = useState<LinkItem | null>(null);
  const [activeVideoQueue, setActiveVideoQueue] = useState<LinkItem[]>([]);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [playlistInitialUrl, setPlaylistInitialUrl] = useState('');
  const [syncTargetFolder, setSyncTargetFolder] = useState<Folder | null>(null);
  const [unlockedFolderIds, setUnlockedFolderIds] = useState<Set<string>>(() => new Set());
  const [appLocked, setAppLocked] = useState<boolean>(() => isAppLockActive());
  const hiddenAtRef = useRef<number | null>(null);
  const [lockModalState, setLockModalState] = useState<{
    mode: LockModalMode;
    targetFolder?: Folder;
    pendingAction?: 'open' | 'lock-folder' | 'unlock-setting';
  } | null>(null);

  const [toastMessage, setToastMessage] = useState('');
  const [undoPayload, setUndoPayload] = useState<UndoPayload | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pendingDeletedMediaIdRef = useRef<string | null>(null);
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);

  const [confirmState, setConfirmState] = useState<{
    type: 'link' | 'folder';
    item: LinkItem | Folder;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [backupBannerTick, setBackupBannerTick] = useState(0);

  const flushPendingDeletedMedia = useCallback(() => {
    const id = pendingDeletedMediaIdRef.current;
    if (id) {
      pendingDeletedMediaIdRef.current = null;
      void deleteLocalMediaBlob(id).catch(() => {});
    }
  }, []);

  const showToast = useCallback(
    (msg: string, undo?: UndoPayload) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      // Soft-deleted local media stays in Trash for 30 days (don't delete blob on toast expire)
      flushPendingDeletedMedia();
      setToastMessage(msg);
      setUndoPayload(undo || null);
      toastTimerRef.current = window.setTimeout(() => {
        setToastMessage('');
        setUndoPayload(null);
        toastTimerRef.current = null;
        flushPendingDeletedMedia();
      }, undo ? 6000 : 3000);
    },
    [flushPendingDeletedMedia]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const backHandlerRef = useRef<() => boolean>(() => false);
  const hasNavGuardRef = useRef(false);
  const ignoreNextPopRef = useRef(false);

  const openFolderViewDirect = useCallback((folderId: string) => {
    setDetailSearch('');
    setSelectedFolder(folderId);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openFolderView = useCallback(
    (folderId: string) => {
      if (folderId !== 'all' && folderId !== 'favorites' && folderId !== 'continue') {
        const target = folders.find((f) => f.id === folderId);
        if (target?.locked && !unlockedFolderIds.has(folderId)) {
          setLockModalState({
            mode: hasFolderCustomPassword(target) ? 'unlock-folder' : 'unlock',
            targetFolder: target,
            pendingAction: 'open',
          });
          return;
        }
      }
      openFolderViewDirect(folderId);
    },
    [folders, unlockedFolderIds, openFolderViewDirect]
  );

  const goBackToCollections = useCallback(() => {
    setSelectedFolder(null);
    setDetailSearch('');
  }, []);

  const hasAnyBackLayer =
    Boolean(confirmState) ||
    Boolean(lockModalState) ||
    Boolean(activeVideoLink) ||
    Boolean(lightboxLink) ||
    Boolean(qrLink) ||
    Boolean(randomLink) ||
    folderModalOpen ||
    linkModalOpen ||
    playlistModalOpen ||
    shareSheetOpen ||
    trashModalOpen ||
    brokenLinksModalOpen ||
    playQueueModalOpen ||
    backupModalOpen ||
    (homeSearchOpen && selectedFolder === null) ||
    selectedFolder !== null;

  const getRemainingLayerCount = useCallback((): number => {
    let count = 0;
    if (confirmState) count += 1;
    if (lockModalState) count += 1;
    if (activeVideoLink) count += 1;
    if (lightboxLink) count += 1;
    if (qrLink) count += 1;
    if (randomLink) count += 1;
    if (folderModalOpen) count += 1;
    if (linkModalOpen) count += 1;
    if (playlistModalOpen) count += 1;
    if (shareSheetOpen) count += 1;
    if (trashModalOpen) count += 1;
    if (brokenLinksModalOpen) count += 1;
    if (playQueueModalOpen) count += 1;
    if (backupModalOpen) count += 1;
    if (homeSearchOpen && selectedFolder === null) count += 1;
    if (selectedFolder !== null) {
      if (
        selectedFolder === 'all' ||
        selectedFolder === 'favorites' ||
        selectedFolder === 'continue'
      ) {
        count += 1;
      } else {
        let depth = 0;
        let curId: string | undefined = selectedFolder;
        const visited = new Set<string>();
        while (curId && !visited.has(curId)) {
          visited.add(curId);
          depth += 1;
          const curFolder = folders.find((f) => f.id === curId);
          curId =
            curFolder?.parentId && folders.some((f) => f.id === curFolder.parentId)
              ? curFolder.parentId
              : undefined;
        }
        count += Math.max(1, depth);
      }
    }
    return count;
  }, [
    confirmState,
    lockModalState,
    activeVideoLink,
    lightboxLink,
    qrLink,
    randomLink,
    folderModalOpen,
    linkModalOpen,
    playlistModalOpen,
    shareSheetOpen,
    trashModalOpen,
    brokenLinksModalOpen,
    playQueueModalOpen,
    backupModalOpen,
    homeSearchOpen,
    selectedFolder,
    folders,
  ]);

  backHandlerRef.current = () => {
    if (confirmState) {
      if (!isDeleting) setConfirmState(null);
      return true;
    }
    if (lockModalState) {
      setLockModalState(null);
      return true;
    }
    if (activeVideoLink) {
      setActiveVideoLink(null);
      setActiveVideoQueue([]);
      return true;
    }
    if (lightboxLink) {
      setLightboxLink(null);
      return true;
    }
    if (qrLink) {
      setQrLink(null);
      return true;
    }
    if (randomLink) {
      setRandomLink(null);
      return true;
    }
    if (folderModalOpen) {
      setFolderModalOpen(false);
      return true;
    }
    if (linkModalOpen) {
      setLinkModalOpen(false);
      setEditingLink(null);
      return true;
    }
    if (playlistModalOpen) {
      setPlaylistModalOpen(false);
      return true;
    }
    if (shareSheetOpen) {
      setShareSheetOpen(false);
      setSharePayload(null);
      return true;
    }
    if (trashModalOpen) {
      setTrashModalOpen(false);
      return true;
    }
    if (brokenLinksModalOpen) {
      setBrokenLinksModalOpen(false);
      return true;
    }
    if (playQueueModalOpen) {
      setPlayQueueModalOpen(false);
      return true;
    }
    if (backupModalOpen) {
      setBackupModalOpen(false);
      return true;
    }
    if (homeSearchOpen && selectedFolder === null) {
      setHomeSearchOpen(false);
      setHomeSearch('');
      return true;
    }
    if (selectedFolder !== null) {
      if (
        selectedFolder !== 'all' &&
        selectedFolder !== 'favorites' &&
        selectedFolder !== 'continue'
      ) {
        const activeFolder = folders.find((f) => f.id === selectedFolder);
        if (activeFolder?.parentId && folders.some((f) => f.id === activeFolder.parentId)) {
          setDetailSearch('');
          setSelectedFolder(activeFolder.parentId);
          window.scrollTo({ top: 0, behavior: 'auto' });
          return true;
        }
      }
      setSelectedFolder(null);
      setDetailSearch('');
      return true;
    }
    return false;
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current !== null) {
        const elapsed = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (elapsed >= prefs.autoLockDelaySec * 1000 && isAppLockActive()) {
          setAppLocked(true);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [prefs.autoLockDelaySec]);

  useEffect(() => {
    const win = window as unknown as {
      ShareLinkHandleBack?: () => boolean;
      ShareLinkShowExitToast?: () => void;
    };
    win.ShareLinkHandleBack = () => backHandlerRef.current();
    win.ShareLinkShowExitToast = () => showToast(t.pressBackAgainToExit);
    const onShowQr = (ev: Event) => {
      const detail = (ev as CustomEvent<LinkItem>).detail;
      if (detail?.url) {
        setQrLink(detail);
      }
    };
    window.addEventListener('sharelink-show-qr', onShowQr);
    return () => {
      delete win.ShareLinkHandleBack;
      delete win.ShareLinkShowExitToast;
      window.removeEventListener('sharelink-show-qr', onShowQr);
    };
  }, [showToast, t.pressBackAgainToExit]);

  useEffect(() => {
    try {
      if (hasAnyBackLayer && !hasNavGuardRef.current) {
        window.history.pushState({ __slNav: 'guard' }, '');
        hasNavGuardRef.current = true;
      } else if (!hasAnyBackLayer && hasNavGuardRef.current) {
        if (window.history.state && window.history.state.__slNav === 'guard') {
          ignoreNextPopRef.current = true;
          hasNavGuardRef.current = false;
          window.history.back();
        } else {
          hasNavGuardRef.current = false;
        }
      }
    } catch {
      // Ignore history API restrictions in sandboxed frames
    }
  }, [hasAnyBackLayer]);

  useEffect(() => {
    const onPopState = () => {
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }
      hasNavGuardRef.current = false;
      const beforeCount = getRemainingLayerCount();
      const handled = backHandlerRef.current();
      if (handled && (isDeleting || beforeCount > 1)) {
        try {
          window.history.pushState({ __slNav: 'guard' }, '');
          hasNavGuardRef.current = true;
        } catch {
          // Ignore history API restrictions
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [getRemainingLayerCount, isDeleting]);

  const refreshFromDB = async () => {
    try {
      setLoadError('');
      const data = await loadInitialData();
      setFolders(data.folders.filter((f) => !f.deletedAt));
      setLinks(data.links.filter((l) => !l.deletedAt));
      setTrashedFolders(
        data.folders
          .filter((f) => Boolean(f.deletedAt))
          .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
      );
      setTrashedLinks(
        data.links
          .filter((l) => Boolean(l.deletedAt))
          .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
      );
    } catch {
      setLoadError(t.loadDbError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshFromDB();
  }, []);

  useEffect(() => {
    const applyNativeShare = (payload: SharePayload | null | undefined) => {
      if (!payload) return;
      if (
        payload.title ||
        payload.text ||
        payload.url ||
        payload.imageDataUrl ||
        (payload.multiItems && payload.multiItems.length > 0)
      ) {
        setSharePayload({
          title: payload.title || undefined,
          text: payload.text || undefined,
          url: payload.url || undefined,
          imageDataUrl: payload.imageDataUrl || undefined,
          localImageUri: payload.localImageUri || undefined,
          mediaType: payload.mediaType || undefined,
          mediaMime: payload.mediaMime || undefined,
          mediaSize: typeof payload.mediaSize === 'number' ? payload.mediaSize : undefined,
          mediaFileName: payload.mediaFileName || undefined,
          multiItems: payload.multiItems && payload.multiItems.length > 0 ? payload.multiItems : undefined,
        });
        setShareSheetOpen(true);
      }
    };

    const win = window as unknown as {
      __SHARELINK_PENDING__?: SharePayload;
    };
    if (win.__SHARELINK_PENDING__) {
      applyNativeShare(win.__SHARELINK_PENDING__);
      delete win.__SHARELINK_PENDING__;
    }

    const onNativeShare = (event: Event) => {
      const custom = event as CustomEvent<SharePayload>;
      applyNativeShare(custom.detail);
    };
    window.addEventListener('sharelink-native-share', onNativeShare);

    const handleShortcut = (rawShortcut: string | null | undefined) => {
      const code = String(rawShortcut || '').trim().toLowerCase();
      if (code === 'favorites') {
        openFolderViewDirect('favorites');
      } else if (code === 'add') {
        setEditingLink(null);
        setLinkModalOpen(true);
      } else if (code === 'playlist') {
        setSyncTargetFolder(null);
        setPlaylistInitialUrl('');
        setPlaylistModalOpen(true);
      } else if (code === 'continue') {
        openFolderViewDirect('continue');
      }
    };

    const onNativeShortcut = (event: Event) => {
      const custom = event as CustomEvent<{ shortcut?: string }>;
      handleShortcut(custom.detail?.shortcut);
    };
    window.addEventListener('sharelink-shortcut', onNativeShortcut);

    const winShortcut = window as unknown as { __SHARELINK_SHORTCUT__?: string };
    if (winShortcut.__SHARELINK_SHORTCUT__) {
      handleShortcut(winShortcut.__SHARELINK_SHORTCUT__);
      delete winShortcut.__SHARELINK_SHORTCUT__;
    }

    const params = new URLSearchParams(window.location.search);
    const shortcutParam = params.get('shortcut');
    if (shortcutParam) {
      handleShortcut(shortcutParam);
      window.history.replaceState({}, '', '/');
    }
    const hasSharedFlag = params.has('shared');
    const hasQueryShareParams =
      window.location.pathname === '/share-target' ||
      params.has('url') ||
      params.has('text') ||
      params.has('title');

    if (hasSharedFlag) {
      void consumePendingShare().then((pending) => {
        if (pending) {
          applyNativeShare(pending);
        }
      });
      window.history.replaceState({}, '', '/');
    } else if (hasQueryShareParams) {
      applyNativeShare({
        title: params.get('title') || undefined,
        text: params.get('text') || undefined,
        url: params.get('url') || undefined,
      });
      window.history.replaceState({}, '', '/');
    }

    return () => {
      window.removeEventListener('sharelink-native-share', onNativeShare);
      window.removeEventListener('sharelink-shortcut', onNativeShortcut);
    };
  }, [openFolderViewDirect]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLinkModalOpen(false);
        setFolderModalOpen(false);
        setBackupModalOpen(false);
        setShareSheetOpen(false);
        setTrashModalOpen(false);
        setBrokenLinksModalOpen(false);
        setPlayQueueModalOpen(false);
        setConfirmState(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const folderMap = useMemo(() => {
    const map: Record<string, Folder> = {};
    for (const f of folders) {
      map[f.id] = f;
    }
    return map;
  }, [folders]);

  const directLinkCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const l of links) {
      counts[l.folderId] = (counts[l.folderId] || 0) + 1;
    }
    return counts;
  }, [links]);

  const subFolderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of folders) {
      if (f.parentId && folderMap[f.parentId]) {
        counts[f.parentId] = (counts[f.parentId] || 0) + 1;
      }
    }
    return counts;
  }, [folders, folderMap]);

  // Aggregate link count (direct + all nested descendant collections)
  const aggregateLinkCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of folders) {
      let total = directLinkCounts[f.id] || 0;
      const descendants = getDescendantFolderIds(folders, f.id);
      for (const id of descendants) {
        total += directLinkCounts[id] || 0;
      }
      counts[f.id] = total;
    }
    return counts;
  }, [folders, directLinkCounts]);

  // First saved link thumbnail per folder (oldest ts; preserves item #1 for imported playlists)
  const folderThumbnails = useMemo(() => {
    const oldestFirst = [...links].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const oldestDirectThumbs: Record<string, string> = {};
    for (const l of oldestFirst) {
      if (l.img && !oldestDirectThumbs[l.folderId]) {
        oldestDirectThumbs[l.folderId] = l.img;
      }
    }
    const newestDirectThumbs: Record<string, string> = {};
    for (const l of links) {
      if (l.img && !newestDirectThumbs[l.folderId]) {
        newestDirectThumbs[l.folderId] = l.img;
      }
    }
    const thumbs: Record<string, string> = {};
    for (const f of folders) {
      if (f.coverImg) {
        thumbs[f.id] = f.coverImg;
        continue;
      }
      const preferNewest = Boolean(f.sourcePlaylistUrl);
      const directMap = preferNewest ? newestDirectThumbs : oldestDirectThumbs;
      if (directMap[f.id]) {
        thumbs[f.id] = directMap[f.id];
        continue;
      }
      const descendants = getDescendantFolderIds(folders, f.id);
      const pool = preferNewest ? links : oldestFirst;
      const match = pool.find((l) => l.img && descendants.has(l.folderId));
      if (match?.img) {
        thumbs[f.id] = match.img;
      }
    }
    return thumbs;
  }, [links, folders]);

  // Up to 4 distinct thumbnail images per folder (for 2x2 collage covers)
  const folderCollages = useMemo(() => {
    const result: Record<string, string[]> = {};
    for (const f of folders) {
      const seen = new Set<string>();
      const list: string[] = [];
      for (const l of links) {
        if (l.folderId === f.id && l.img && !seen.has(l.img)) {
          seen.add(l.img);
          list.push(l.img);
          if (list.length >= 4) break;
        }
      }
      if (list.length < 4) {
        const descendants = getDescendantFolderIds(folders, f.id);
        for (const l of links) {
          if (descendants.has(l.folderId) && l.img && !seen.has(l.img)) {
            seen.add(l.img);
            list.push(l.img);
            if (list.length >= 4) break;
          }
        }
      }
      result[f.id] = list;
    }
    return result;
  }, [links, folders]);

  // Top-level collections (pinned first, then manual drag order)
  const rootFolders = useMemo(() => {
    return folders
      .filter((f) => !f.parentId || !folderMap[f.parentId])
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        const orderA = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
        const orderB = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
        return orderA - orderB;
      });
  }, [folders, folderMap]);

  const homeStats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let newThisWeekCount = 0;
    let unwatchedCount = 0;
    let totalLocalBytes = 0;
    for (const l of links) {
      if ((l.ts || 0) >= weekAgo) newThisWeekCount += 1;
      if (!l.watched) unwatchedCount += 1;
      if (isLocalMediaUrl(l.url) && typeof l.mediaSize === 'number') {
        totalLocalBytes += l.mediaSize;
      }
    }
    return { newThisWeekCount, unwatchedCount, totalLocalBytes };
  }, [links]);

  const filteredHomeChipLinks = useMemo(() => {
    if (activeHomeChip === 'all') return [];
    return links.filter((l) => {
      if (activeHomeChip === 'local') return isLocalMediaUrl(l.url);
      if (activeHomeChip === 'images') return isDirectImageUrl(l.url);
      if (activeHomeChip === 'unwatched') return !l.watched;
      return getLinkSource(l.url) === activeHomeChip;
    });
  }, [links, activeHomeChip]);

  // Ordered flat list with parent followed by nested children (for ShareTargetSheet)
  const hierarchicalFolders = useMemo(() => {
    const ordered: Folder[] = [];
    const visited = new Set<string>();
    const visit = (folder: Folder) => {
      if (visited.has(folder.id)) return;
      visited.add(folder.id);
      ordered.push(folder);
      const kids = folders.filter((f) => f.parentId === folder.id);
      for (const kid of kids) visit(kid);
    };
    for (const root of rootFolders) visit(root);
    for (const f of folders) visit(f);
    return ordered;
  }, [folders, rootFolders]);

  const latestGlobalThumb = useMemo(() => {
    const oldestFirst = [...links].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    return oldestFirst.find((l) => Boolean(l.img))?.img || '';
  }, [links]);

  const currentFolder =
    selectedFolder && selectedFolder !== 'all' && selectedFolder !== 'favorites'
      ? folderMap[selectedFolder] || null
      : null;

  const currentBreadcrumbs = useMemo(() => {
    if (!currentFolder) return [];
    return getFolderBreadcrumb(folders, currentFolder.id);
  }, [folders, currentFolder]);

  const currentChildFolders = useMemo(() => {
    if (!currentFolder) return [];
    return folders
      .filter((f) => f.parentId === currentFolder.id)
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [folders, currentFolder]);

  const isFolderHiddenByLock = useCallback(
    (folderId: string): boolean => {
      const f = folderMap[folderId];
      if (!f) return false;
      return Boolean(f.locked) && !unlockedFolderIds.has(f.id);
    },
    [folderMap, unlockedFolderIds]
  );

  const favoriteLinks = useMemo(() => {
    return links.filter((l) => Boolean(l.favorite) && !isFolderHiddenByLock(l.folderId));
  }, [links, isFolderHiddenByLock]);

  const latestFavoriteThumb = useMemo(() => {
    const oldestFirst = [...favoriteLinks].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    return oldestFirst.find((l) => Boolean(l.img))?.img || '';
  }, [favoriteLinks]);

  const continueLinks = useMemo(() => {
    return links
      .filter(
        (l) =>
          !l.watched &&
          (l.watchProgressSec || 0) > 5 &&
          !isFolderHiddenByLock(l.folderId)
      )
      .sort((a, b) => (b.lastPlayedAt || b.ts || 0) - (a.lastPlayedAt || a.ts || 0));
  }, [links, isFolderHiddenByLock]);

  const latestContinueThumb = useMemo(() => {
    return continueLinks.find((l) => Boolean(l.img))?.img || '';
  }, [continueLinks]);

  const allTags = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const l of links) {
      if (Array.isArray(l.tags)) {
        for (const tg of l.tags) {
          const clean = tg.trim();
          if (clean) counts[clean] = (counts[clean] || 0) + 1;
        }
      }
    }
    return Object.keys(counts).sort((a, b) => (counts[b] || 0) - (counts[a] || 0));
  }, [links]);

  const filteredDetailLinks = useMemo(() => {
    if (!selectedFolder) return [];
    const q = detailSearch.trim().toLowerCase();
    const list = links.filter((link) => {
      if (
        (selectedFolder === 'all' ||
          selectedFolder === 'favorites' ||
          selectedFolder === 'continue') &&
        isFolderHiddenByLock(link.folderId)
      ) {
        return false;
      }
      const matchesFolder =
        selectedFolder === 'all' ||
        (selectedFolder === 'favorites'
          ? Boolean(link.favorite)
          : selectedFolder === 'continue'
            ? !link.watched && (link.watchProgressSec || 0) > 5
            : link.folderId === selectedFolder);
      if (!matchesFolder) return false;
      if (!q) return true;
      const folderName = (folderMap[link.folderId]?.name || '').toLowerCase();
      const tagsMatch = Array.isArray(link.tags)
        ? link.tags.some((tg) => tg.toLowerCase().includes(q))
        : false;
      return (
        link.title.toLowerCase().includes(q) ||
        link.url.toLowerCase().includes(q) ||
        (link.note || '').toLowerCase().includes(q) ||
        folderName.includes(q) ||
        tagsMatch
      );
    });

    return [...list].sort((a, b) => {
      if (selectedFolder === 'continue') {
        return (b.lastPlayedAt || b.ts || 0) - (a.lastPlayedAt || a.ts || 0);
      }
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      if (sortOrder === 'oldest') return (a.ts || 0) - (b.ts || 0);
      if (sortOrder === 'title') return a.title.localeCompare(b.title, lang);
      return (b.ts || 0) - (a.ts || 0);
    });
  }, [links, selectedFolder, detailSearch, sortOrder, folderMap, lang, isFolderHiddenByLock]);

  const homeSearchResults = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    if (!q) return null;
    const matchedFolders = folders
      .filter((f) => f.name.toLowerCase().includes(q))
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    const matchedLinks = links
      .filter((link) => {
        if (isFolderHiddenByLock(link.folderId)) return false;
        const folderName = (folderMap[link.folderId]?.name || '').toLowerCase();
        const tagsMatch = Array.isArray(link.tags)
          ? link.tags.some((tg) => tg.toLowerCase().includes(q))
          : false;
        return (
          link.title.toLowerCase().includes(q) ||
          link.url.toLowerCase().includes(q) ||
          (link.note || '').toLowerCase().includes(q) ||
          folderName.includes(q) ||
          tagsMatch
        );
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    return { matchedFolders, matchedLinks };
  }, [homeSearch, folders, links, folderMap, isFolderHiddenByLock]);

  const fallbackFolder: Folder = folderMap['gen'] || {
    id: 'gen',
    name: 'عام',
    icon: '🔖',
    color: '#3b82f6',
  };

  const handleOpenNewLink = () => {
    setEditingLink(null);
    setLinkModalOpen(true);
  };

  const handleEditLink = (link: LinkItem) => {
    setEditingLink(link);
    setLinkModalOpen(true);
  };

  const handleSaveLink = async (data: {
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
    localImageUri?: string;
    favorite?: boolean;
    tags?: string[];
  }): Promise<LinkItem> => {
    const existing = data.id ? links.find((l) => l.id === data.id) : undefined;
    const cleanUrl = stripTrackingParams(data.url);
    const nextLink: LinkItem = {
      id: data.id || `l_${Date.now()}`,
      url: cleanUrl,
      title: data.title,
      folderId: data.folderId,
      note: data.note,
      img: data.img,
      ts: existing ? existing.ts : Date.now(),
      pinned: existing?.pinned,
      watchProgressSec: existing?.watchProgressSec,
      watchDurationSec: existing?.watchDurationSec,
      watched: existing?.watched,
      lastPlayedAt: existing?.lastPlayedAt,
      timestamps: existing?.timestamps,
      favorite: data.favorite !== undefined ? data.favorite : existing?.favorite,
      tags: data.tags !== undefined ? data.tags : existing?.tags,
      ...(data.mediaType ? { mediaType: data.mediaType } : {}),
      ...(data.mediaMime ? { mediaMime: data.mediaMime } : {}),
      ...(typeof data.mediaSize === 'number' ? { mediaSize: data.mediaSize } : {}),
      ...(data.mediaFileName ? { mediaFileName: data.mediaFileName } : {}),
      ...(data.mediaStorage ? { mediaStorage: data.mediaStorage } : {}),
      ...(data.localImageUri
        ? { localImageUri: data.localImageUri }
        : existing?.localImageUri
          ? { localImageUri: existing.localImageUri }
          : {}),
    };
    await putLink(nextLink);
    setLinks((prev) => {
      const updated = existing
        ? prev.map((l) => (l.id === nextLink.id ? nextLink : l))
        : [nextLink, ...prev];
      return updated.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    });
    return nextLink;
  };

  const handleRefreshLinkPreview = async (link: LinkItem, silent = false) => {
    try {
      const preview = await fetchLinkPreview(link.url);
      const domain = extractDomain(link.url);
      const nextImg = preview.thumbnailDataUrl || link.img;
      const shouldReplaceTitle =
        Boolean(preview.title) &&
        (!link.title.trim() ||
          link.title.trim() === domain ||
          link.title.includes('يرجى زيارة فيسبوك لاستكشاف'));
      const nextTitle = shouldReplaceTitle ? preview.title : link.title;

      if (nextImg !== link.img || nextTitle !== link.title) {
        const updated: LinkItem = { ...link, img: nextImg, title: nextTitle };
        await putLink(updated);
        setLinks((prev) => prev.map((l) => (l.id === link.id ? updated : l)));
        if (!silent) showToast(t.toastPreviewUpdated);
      } else if (!silent) {
        showToast(t.toastPreviewUnavailable);
      }
    } catch {
      if (!silent) showToast(t.toastPreviewError);
    }
  };

  const handleMoveLink = async (link: LinkItem, targetFolderId: string) => {
    const updatedLink: LinkItem = { ...link, folderId: targetFolderId };
    await putLink(updatedLink);
    setLinks((prev) => prev.map((l) => (l.id === link.id ? updatedLink : l)));
    const targetName = folderMap[targetFolderId]?.name || t.collectionFallback;
    showToast(t.toastLinkMoved(targetName));
  };

  const handleSaveFolder = async (data: {
    id?: string;
    name: string;
    icon: string;
    color: string;
    parentId: string | null;
    coverImg?: string | null;
  }) => {
    const existing = data.id ? folders.find((f) => f.id === data.id) : undefined;
    const nextCoverImg =
      data.coverImg === undefined
        ? existing?.coverImg
        : data.coverImg || undefined;
    const nextFolder: Folder = {
      id: data.id || `f_${Date.now()}`,
      name: data.name,
      icon: data.icon,
      color: data.color,
      parentId: data.parentId || null,
      pinned: existing?.pinned,
      locked: existing?.locked,
      sourcePlaylistUrl: existing?.sourcePlaylistUrl,
      sourcePlaylistId: existing?.sourcePlaylistId,
      lastPlaylistSyncedAt: existing?.lastPlaylistSyncedAt,
      order: existing?.order,
      coverImg: nextCoverImg,
    };
    await putFolder(nextFolder);
    setFolders((prev) => {
      const exists = prev.some((f) => f.id === nextFolder.id);
      return exists
        ? prev.map((f) => (f.id === nextFolder.id ? nextFolder : f))
        : [...prev, nextFolder];
    });
  };

  const handleTogglePinLink = async (link: LinkItem) => {
    const updated: LinkItem = { ...link, pinned: !link.pinned };
    await putLink(updated);
    setLinks((prev) => prev.map((l) => (l.id === link.id ? updated : l)));
    showToast(updated.pinned ? t.toastPinned : t.toastUnpinned);
  };

  const handleSaveProgress = useCallback(
    (linkId: string, progressSec: number, durationSec: number, watched?: boolean) => {
      setLinks((prev) => {
        const target = prev.find((l) => l.id === linkId);
        if (!target) return prev;
        const nextWatched = watched !== undefined ? watched : target.watched;
        const updated: LinkItem = {
          ...target,
          watchProgressSec: Math.max(0, Math.floor(progressSec)),
          watchDurationSec: durationSec > 0 ? Math.floor(durationSec) : target.watchDurationSec,
          watched: nextWatched,
          lastPlayedAt: Date.now(),
        };
        void putLink(updated).catch(() => {});
        return prev.map((l) => (l.id === linkId ? updated : l));
      });
    },
    []
  );

  const handleSaveTimestamps = useCallback(
    (linkId: string, timestamps: MediaTimestamp[]) => {
      setLinks((prev) => {
        const target = prev.find((l) => l.id === linkId);
        if (!target) return prev;
        const updated: LinkItem = { ...target, timestamps };
        void putLink(updated).catch(() => {});
        return prev.map((l) => (l.id === linkId ? updated : l));
      });
      setActiveVideoLink((curr) =>
        curr && curr.id === linkId ? { ...curr, timestamps } : curr
      );
      showToast(t.playerTimestampSaved);
    },
    [showToast, t.playerTimestampSaved]
  );

  const handleToggleWatchedLink = async (link: LinkItem) => {
    const nextWatched = !link.watched;
    const updated: LinkItem = {
      ...link,
      watched: nextWatched,
      watchProgressSec: nextWatched ? link.watchDurationSec || 0 : 0,
    };
    await putLink(updated);
    setLinks((prev) => prev.map((l) => (l.id === link.id ? updated : l)));
  };

  const handleToggleFavoriteLink = async (link: LinkItem) => {
    const nextFav = !link.favorite;
    const updated: LinkItem = { ...link, favorite: nextFav };
    await putLink(updated);
    setLinks((prev) => prev.map((l) => (l.id === link.id ? updated : l)));
    showToast(nextFav ? t.toastFavoriteAdded : t.toastFavoriteRemoved);
  };

  const applyLockFolder = async (folder: Folder, locked: boolean) => {
    const updated: Folder = { ...folder, locked };
    await putFolder(updated);
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? updated : f)));
    setUnlockedFolderIds((prev) => {
      const next = new Set(prev);
      next.delete(folder.id);
      return next;
    });
    if (locked && selectedFolder === folder.id) {
      goBackToCollections();
    }
    showToast(locked ? t.toastCollectionLocked : t.toastCollectionUnlocked);
  };

  const handleToggleLockFolder = (folder: Folder) => {
    if (folder.locked) {
      setLockModalState({
        mode: hasFolderCustomPassword(folder) ? 'unlock-folder' : 'unlock',
        targetFolder: folder,
        pendingAction: 'unlock-setting',
      });
      return;
    }
    if (!hasAppPin() && !canUseNativeDeviceAuth()) {
      setLockModalState({
        mode: 'setup-folder',
        targetFolder: folder,
        pendingAction: 'lock-folder',
      });
      return;
    }
    void applyLockFolder(folder, true);
  };

  const handleRelockFolder = (folder: Folder) => {
    setUnlockedFolderIds((prev) => {
      const next = new Set(prev);
      next.delete(folder.id);
      return next;
    });
    if (selectedFolder === folder.id) {
      goBackToCollections();
    }
    showToast(t.toastCollectionLocked);
  };

  const handleTogglePinFolder = async (folder: Folder) => {
    const updated: Folder = { ...folder, pinned: !folder.pinned };
    await putFolder(updated);
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? updated : f)));
    showToast(updated.pinned ? t.toastPinned : t.toastUnpinned);
  };

  const handleReorderFolders = useCallback(async (orderedIds: string[]) => {
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => orderMap.set(id, idx));
    const changed: Folder[] = [];
    setFolders((prev) =>
      prev.map((f) => {
        const nextOrder = orderMap.get(f.id);
        if (nextOrder === undefined || f.order === nextOrder) return f;
        const updated = { ...f, order: nextOrder };
        changed.push(updated);
        return updated;
      })
    );
    for (const f of changed) {
      try {
        await putFolder(f);
      } catch {
        // Ignore individual write errors
      }
    }
  }, []);

  const pickRandomLink = useCallback(() => {
    if (links.length === 0) return;
    const pool = links.filter((l) => !l.watched);
    const source = pool.length >= 2 ? pool : links;
    const candidates = randomLink ? source.filter((l) => l.id !== randomLink.id) : source;
    const pickPool = candidates.length > 0 ? candidates : source;
    const chosen = pickPool[Math.floor(Math.random() * pickPool.length)];
    setRandomLink(chosen);
  }, [links, randomLink]);

  useEffect(() => {
    if (loading || selectedFolder !== null) return;
    let cancelled = false;
    const checkClipboard = async () => {
      try {
        if (!navigator.clipboard?.readText || !document.hasFocus()) return;
        const text = (await navigator.clipboard.readText()).trim();
        if (cancelled || !text || text.length > 1000) return;
        const match = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
        if (!match) return;
        const candidateUrl = match[0].replace(/[),.;]+$/, '');
        const norm = normalizeUrl(candidateUrl);
        if (!norm) return;
        try {
          if (sessionStorage.getItem(`sharelink_clip_dismiss_${norm}`)) return;
        } catch {
          // Ignore storage error
        }
        const exists = links.some((l) => normalizeUrl(l.url) === norm);
        if (!exists && !cancelled) {
          setClipboardOfferUrl(candidateUrl);
        }
      } catch {
        // Clipboard permission denied or unavailable — silently skip
      }
    };
    const timer = window.setTimeout(() => void checkClipboard(), 600);
    const onFocus = () => void checkClipboard();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loading, selectedFolder, links]);

  const handleUndoDelete = async () => {
    if (!undoPayload) return;
    const payload = undoPayload;
    setUndoPayload(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }

    try {
      if (payload.kind === 'link' && payload.deletedLink) {
        const restored: LinkItem = { ...payload.deletedLink, deletedAt: undefined };
        await putLink(restored);
        setTrashedLinks((prev) => prev.filter((l) => l.id !== restored.id));
        setLinks((prev) => {
          const exists = prev.some((l) => l.id === restored.id);
          const next = exists ? prev : [restored, ...prev];
          return next.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        });
      } else if (payload.kind === 'folder' && payload.deletedFolder) {
        const restoredFolder: Folder = { ...payload.deletedFolder, deletedAt: undefined };
        await putFolder(restoredFolder);
        setTrashedFolders((prev) => prev.filter((f) => f.id !== restoredFolder.id));
        for (const l of payload.movedLinks || []) {
          await putLink(l);
        }
        for (const child of payload.movedChildFolders || []) {
          await putFolder(child);
        }
        setFolders((prev) => {
          const childMap = new Map(
            (payload.movedChildFolders || []).map((c) => [c.id, c])
          );
          const next = prev.map((f) => childMap.get(f.id) || f);
          if (!next.some((f) => f.id === restoredFolder.id)) {
            next.push(restoredFolder);
          }
          return next;
        });
        if (payload.movedLinks && payload.movedLinks.length > 0) {
          const linkMap = new Map(payload.movedLinks.map((l) => [l.id, l]));
          setLinks((prev) => prev.map((l) => linkMap.get(l.id) || l));
        }
      }
      showToast(t.toastRestored);
    } catch {
      showToast(t.toastDeleteFailed);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmState || isDeleting) return;
    setIsDeleting(true);
    try {
      const deletedAt = Date.now();
      if (confirmState.type === 'link') {
        const target = confirmState.item as LinkItem;
        const trashed: LinkItem = { ...target, deletedAt };
        await putLink(trashed);
        setLinks((prev) => prev.filter((l) => l.id !== target.id));
        setTrashedLinks((prev) => [trashed, ...prev.filter((l) => l.id !== target.id)]);
        showToast(t.trashMovedToast, { kind: 'link', deletedLink: target });
      } else {
        const target = confirmState.item as Folder;
        const fallbackParentId =
          target.parentId && folderMap[target.parentId] ? target.parentId : null;
        const fallbackLinkFolderId = fallbackParentId || 'gen';

        const linksToReassign = links.filter((l) => l.folderId === target.id);
        for (const l of linksToReassign) {
          await putLink({ ...l, folderId: fallbackLinkFolderId });
        }

        const childFoldersToReparent = folders.filter((f) => f.parentId === target.id);
        for (const child of childFoldersToReparent) {
          await putFolder({ ...child, parentId: fallbackParentId });
        }

        const trashedFolder: Folder = { ...target, deletedAt };
        await putFolder(trashedFolder);
        setLinks((prev) =>
          prev.map((l) =>
            l.folderId === target.id ? { ...l, folderId: fallbackLinkFolderId } : l
          )
        );
        setFolders((prev) =>
          prev
            .filter((f) => f.id !== target.id)
            .map((f) => (f.parentId === target.id ? { ...f, parentId: fallbackParentId } : f))
        );
        setTrashedFolders((prev) => [trashedFolder, ...prev.filter((f) => f.id !== target.id)]);
        if (selectedFolder === target.id) {
          setSelectedFolder(fallbackParentId);
        }
        showToast(t.trashMovedToast, {
          kind: 'folder',
          deletedFolder: target,
          movedLinks: linksToReassign,
          movedChildFolders: childFoldersToReparent,
        });
      }
      setConfirmState(null);
    } catch {
      showToast(t.toastDeleteFailed);
      setConfirmState(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRestoreLinkFromTrash = async (link: LinkItem) => {
    const destFolderId = folderMap[link.folderId] ? link.folderId : folders[0]?.id || 'gen';
    const restored: LinkItem = { ...link, folderId: destFolderId, deletedAt: undefined };
    await putLink(restored);
    setTrashedLinks((prev) => prev.filter((l) => l.id !== link.id));
    setLinks((prev) =>
      [restored, ...prev.filter((l) => l.id !== link.id)].sort((a, b) => (b.ts || 0) - (a.ts || 0))
    );
    showToast(t.trashRestoredToast);
  };

  const handleRestoreFolderFromTrash = async (folder: Folder) => {
    const restored: Folder = {
      ...folder,
      parentId: folder.parentId && folderMap[folder.parentId] ? folder.parentId : null,
      deletedAt: undefined,
    };
    await putFolder(restored);
    setTrashedFolders((prev) => prev.filter((f) => f.id !== folder.id));
    setFolders((prev) => [...prev.filter((f) => f.id !== folder.id), restored]);
    showToast(t.trashRestoredToast);
  };

  const handleDeleteLinkForever = async (link: LinkItem) => {
    if (link.mediaStorage === 'idb' && isLocalMediaUrl(link.url)) {
      const mediaId = getLocalMediaIdFromUrl(link.url);
      if (mediaId) await deleteLocalMediaBlob(mediaId).catch(() => {});
    }
    await deleteLinkFromDB(link.id);
    setTrashedLinks((prev) => prev.filter((l) => l.id !== link.id));
    showToast(t.trashDeletedForeverToast);
  };

  const handleDeleteFolderForever = async (folder: Folder) => {
    await deleteFolderFromDB(folder.id);
    setTrashedFolders((prev) => prev.filter((f) => f.id !== folder.id));
    showToast(t.trashDeletedForeverToast);
  };

  const handleEmptyTrash = async () => {
    for (const l of trashedLinks) {
      if (l.mediaStorage === 'idb' && isLocalMediaUrl(l.url)) {
        const mediaId = getLocalMediaIdFromUrl(l.url);
        if (mediaId) await deleteLocalMediaBlob(mediaId).catch(() => {});
      }
      await deleteLinkFromDB(l.id);
    }
    for (const f of trashedFolders) {
      await deleteFolderFromDB(f.id);
    }
    setTrashedLinks([]);
    setTrashedFolders([]);
    showToast(t.trashEmptiedToast);
  };

  const handleBulkMove = async (linkIds: string[], targetFolderId: string) => {
    const idSet = new Set(linkIds);
    const updatedList: LinkItem[] = [];
    for (const l of links) {
      if (idSet.has(l.id)) {
        const next = { ...l, folderId: targetFolderId };
        await putLink(next);
        updatedList.push(next);
      }
    }
    const map = new Map(updatedList.map((l) => [l.id, l]));
    setLinks((prev) => prev.map((l) => map.get(l.id) || l));
    showToast(t.bulkMovedToast(updatedList.length));
  };

  const handleBulkFavorite = async (linkIds: string[]) => {
    const idSet = new Set(linkIds);
    const targets = links.filter((l) => idSet.has(l.id));
    const shouldAdd = targets.some((l) => !l.favorite);
    const map = new Map<string, LinkItem>();
    for (const l of targets) {
      const next = { ...l, favorite: shouldAdd };
      await putLink(next);
      map.set(l.id, next);
    }
    setLinks((prev) => prev.map((l) => map.get(l.id) || l));
    showToast(t.bulkFavoritedToast(targets.length));
  };

  const handleBulkWatched = async (linkIds: string[]) => {
    const idSet = new Set(linkIds);
    const targets = links.filter((l) => idSet.has(l.id));
    const shouldWatch = targets.some((l) => !l.watched);
    const map = new Map<string, LinkItem>();
    for (const l of targets) {
      const next: LinkItem = {
        ...l,
        watched: shouldWatch,
        watchProgressSec: shouldWatch ? l.watchDurationSec || 0 : 0,
      };
      await putLink(next);
      map.set(l.id, next);
    }
    setLinks((prev) => prev.map((l) => map.get(l.id) || l));
    showToast(t.bulkWatchedToast(targets.length));
  };

  const handleBulkAddTag = async (linkIds: string[], tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    const idSet = new Set(linkIds);
    const map = new Map<string, LinkItem>();
    for (const l of links) {
      if (!idSet.has(l.id)) continue;
      const existingTags = Array.isArray(l.tags) ? l.tags : [];
      if (existingTags.includes(clean)) continue;
      const next: LinkItem = { ...l, tags: [...existingTags, clean] };
      await putLink(next);
      map.set(l.id, next);
    }
    setLinks((prev) => prev.map((l) => map.get(l.id) || l));
    showToast(t.bulkTaggedToast(idSet.size, clean));
  };

  const handleBulkDelete = async (linkIds: string[]) => {
    const idSet = new Set(linkIds);
    const deletedAt = Date.now();
    const trashed: LinkItem[] = [];
    for (const l of links) {
      if (idSet.has(l.id)) {
        const next: LinkItem = { ...l, deletedAt };
        await putLink(next);
        trashed.push(next);
      }
    }
    setLinks((prev) => prev.filter((l) => !idSet.has(l.id)));
    setTrashedLinks((prev) => [...trashed, ...prev]);
    showToast(t.bulkDeletedToast(trashed.length));
  };

  const handleImportBackup = async (payload: BackupPayload) => {
    const result = await importBackupData(payload);
    await refreshFromDB();
    return result;
  };

  const handleImportYouTubePlaylist = async (payload: {
    items: YouTubePlaylistVideoItem[];
    createNewFolder: boolean;
    newFolderName: string;
    targetFolderId: string;
    playlistId: string;
    playlistUrl: string;
  }) => {
    let destFolderId = payload.targetFolderId;
    let destFolderName = folderMap[destFolderId]?.name || t.collectionFallback;
    const syncedAt = Date.now();

    if (payload.createNewFolder) {
      const folderId = `f_${syncedAt}`;
      const newFolder: Folder = {
        id: folderId,
        name: payload.newFolderName.trim() || 'YouTube Playlist',
        icon: '🎬',
        color: '#ef4444',
        parentId: null,
        sourcePlaylistUrl: payload.playlistUrl || undefined,
        sourcePlaylistId: payload.playlistId || undefined,
        lastPlaylistSyncedAt: syncedAt,
      };
      await putFolder(newFolder);
      setFolders((prev) => [...prev, newFolder]);
      destFolderId = folderId;
      destFolderName = newFolder.name;
    } else if (payload.playlistUrl && folderMap[destFolderId]) {
      const updatedFolder: Folder = {
        ...folderMap[destFolderId],
        sourcePlaylistUrl: payload.playlistUrl,
        sourcePlaylistId: payload.playlistId || folderMap[destFolderId].sourcePlaylistId,
        lastPlaylistSyncedAt: syncedAt,
      };
      await putFolder(updatedFolder);
      setFolders((prev) => prev.map((f) => (f.id === destFolderId ? updatedFolder : f)));
    }

    const baseTs = Date.now();
    const addedLinks: LinkItem[] = [];
    for (let i = 0; i < payload.items.length; i += 1) {
      const it = payload.items[i];
      const item: LinkItem = {
        id: `l_${baseTs}_${i}_${it.videoId}`,
        url: it.url,
        title: it.title,
        folderId: destFolderId,
        note: it.duration || '',
        img: it.thumbnailUrl || '',
        // Preserve playlist order when sorted newest-first
        ts: baseTs + (payload.items.length - i),
      };
      await putLink(item);
      addedLinks.push(item);
    }

    setLinks((prev) => [...addedLinks, ...prev].sort((a, b) => (b.ts || 0) - (a.ts || 0)));
    showToast(t.playlistImportedToast(addedLinks.length, destFolderName));
    openFolderViewDirect(destFolderId);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem('sharelink_play_queue_v1', JSON.stringify(playQueueOrder));
    } catch {
      // Ignore storage quota errors
    }
  }, [playQueueOrder]);

  const playQueueItems = useMemo(() => {
    if (playQueueOrder.length === 0) return [];
    const byId = new Map<string, LinkItem>();
    for (const l of links) byId.set(l.id, l);
    const resolved: LinkItem[] = [];
    for (const id of playQueueOrder) {
      const found = byId.get(id);
      if (found) resolved.push(found);
    }
    return resolved;
  }, [links, playQueueOrder]);

  const playQueueIdSet = useMemo(
    () => new Set(playQueueItems.map((item) => item.id)),
    [playQueueItems]
  );

  const handleToggleQueueLink = useCallback(
    (link: LinkItem) => {
      setPlayQueueOrder((prev) => {
        if (prev.includes(link.id)) {
          showToast(t.removedFromQueueToast);
          return prev.filter((id) => id !== link.id);
        }
        showToast(t.addedToQueueToast);
        return [...prev, link.id];
      });
    },
    [showToast, t.addedToQueueToast, t.removedFromQueueToast]
  );

  const handleBulkAddToQueue = useCallback(
    (linkIds: string[]) => {
      const idSet = new Set(linkIds);
      const playableIds = links
        .filter((l) =>
          idSet.has(l.id) &&
          Boolean(
            detectVideoUrl(l.url, {
              mediaType: l.mediaType,
              mediaMime: l.mediaMime,
              mediaFileName: l.mediaFileName,
            })
          )
        )
        .map((l) => l.id);

      if (playableIds.length === 0) {
        showToast(t.noPlayableSelectedToast);
        return;
      }

      setPlayQueueOrder((prev) => {
        const existing = new Set(prev);
        const toAdd = playableIds.filter((id) => !existing.has(id));
        if (toAdd.length === 0) return prev;
        showToast(t.bulkAddedToQueueToast(toAdd.length));
        return [...prev, ...toAdd];
      });
    },
    [links, showToast, t.bulkAddedToQueueToast, t.noPlayableSelectedToast]
  );

  const handleMoveQueueItem = useCallback((index: number, direction: -1 | 1) => {
    setPlayQueueOrder((prev) => {
      const activeIds = prev.filter((id) => links.some((l) => l.id === id));
      const targetIdx = index + direction;
      if (index < 0 || index >= activeIds.length || targetIdx < 0 || targetIdx >= activeIds.length) {
        return prev;
      }
      const next = [...activeIds];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  }, [links]);

  const handleRemoveFromQueue = useCallback(
    (linkId: string) => {
      setPlayQueueOrder((prev) => prev.filter((id) => id !== linkId));
      showToast(t.removedFromQueueToast);
    },
    [showToast, t.removedFromQueueToast]
  );

  const handleClearQueue = useCallback(() => {
    setPlayQueueOrder([]);
    showToast(t.queueClearedToast);
  }, [showToast, t.queueClearedToast]);

  const handlePlayVideo = useCallback((link: LinkItem, queue?: LinkItem[]) => {
    const info = detectVideoUrl(link.url, {
      mediaType: link.mediaType,
      mediaMime: link.mediaMime,
      mediaFileName: link.mediaFileName,
    });
    if (!canUseInternalPlayer(info)) {
      if (!tryOpenInOriginalApp(link.url)) {
        window.open(link.url, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    setActiveVideoQueue(queue && queue.length > 1 ? queue : []);
    setActiveVideoLink(link);
  }, []);

  const handleBatchFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const destFolderId =
      selectedFolder && selectedFolder !== 'all' && selectedFolder !== 'favorites'
        ? selectedFolder
        : 'gen';
    showToast(t.batchAddingFiles);
    const baseTs = Date.now();
    const added: LinkItem[] = [];
    const extractThumbs = files.length <= 15;

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      try {
        const isAudio =
          file.type.startsWith('audio/') ||
          /\.(mp3|m4a|aac|wav|flac|opus|ogg)$/i.test(file.name);
        const mediaType: 'video' | 'audio' = isAudio ? 'audio' : 'video';
        const mediaId = `lm_${baseTs}_${i}`;
        await saveLocalMediaBlob({
          id: mediaId,
          blob: file,
          mimeType: file.type || (isAudio ? 'audio/mpeg' : 'video/mp4'),
          fileName: file.name,
          size: file.size,
          mediaType,
          ts: baseTs + i,
        });
        const thumb = !isAudio && extractThumbs
          ? await extractVideoThumbnailFromFile(file).catch(() => '')
          : '';
        const cleanTitle = file.name.replace(/\.[^.]+$/, '') || file.name;
        const item: LinkItem = {
          id: `l_${baseTs}_${i}`,
          url: `local-media://${mediaId}`,
          title: cleanTitle,
          folderId: destFolderId,
          note: '',
          img: thumb,
          ts: baseTs + (files.length - i),
          mediaType,
          mediaMime: file.type || (isAudio ? 'audio/mpeg' : 'video/mp4'),
          mediaSize: file.size,
          mediaFileName: file.name,
          mediaStorage: 'idb',
        };
        await putLink(item);
        added.push(item);
      } catch {
        // Skip failed file
      }
    }

    if (added.length > 0) {
      setLinks((prev) => [...added, ...prev].sort((a, b) => (b.ts || 0) - (a.ts || 0)));
      showToast(t.batchAddedFilesToast(added.length));
    } else {
      showToast(t.localMediaSaveError);
    }
  };

  const handleTriggerBatchLocalFiles = async () => {
    const destFolderId =
      selectedFolder && selectedFolder !== 'all' && selectedFolder !== 'favorites'
        ? selectedFolder
        : 'gen';

    if (
      typeof window !== 'undefined' &&
      typeof window.ShareLinkNative?.pickLocalMediaMultiple === 'function'
    ) {
      const res = await pickNativeLocalMediaMultiple('video');
      if (!res || res.cancelled || !res.items || res.items.length === 0) return;
      const baseTs = Date.now();
      const added: LinkItem[] = [];
      for (let i = 0; i < res.items.length; i += 1) {
        const picked = res.items[i];
        if (!picked || picked.cancelled || !picked.uri) continue;
        const fileName = picked.fileName || (picked.mediaType === 'audio' ? 'audio' : 'video');
        const cleanTitle = fileName.replace(/\.[^.]+$/, '') || fileName;
        const item: LinkItem = {
          id: `l_${baseTs}_${i}`,
          url: picked.uri,
          title: cleanTitle,
          folderId: destFolderId,
          note: '',
          img: picked.thumbnailDataUrl || '',
          ts: baseTs + (res.items.length - i),
          mediaType: picked.mediaType || 'video',
          mediaMime: picked.mimeType || 'video/*',
          mediaSize: picked.size || 0,
          mediaFileName: fileName,
          mediaStorage: 'android',
        };
        await putLink(item);
        added.push(item);
      }
      if (added.length > 0) {
        setLinks((prev) => [...added, ...prev].sort((a, b) => (b.ts || 0) - (a.ts || 0)));
        showToast(t.batchAddedFilesToast(added.length));
      }
      return;
    }

    batchFileInputRef.current?.click();
  };

  const handleFetchMissingPreviews = async (
    onProgress: (done: number, total: number) => void
  ): Promise<number> => {
    const targets = links.filter((l) => !l.img && !isLocalMediaUrl(l.url));
    if (targets.length === 0) return 0;

    let updatedCount = 0;
    const updatedMap = new Map<string, LinkItem>();

    for (let i = 0; i < targets.length; i += 1) {
      const link = targets[i];
      try {
        const preview = await fetchLinkPreview(link.url);
        const domain = extractDomain(link.url);
        const nextImg = preview.thumbnailDataUrl || link.img;
        const shouldReplaceTitle =
          Boolean(preview.title) &&
          (!link.title.trim() ||
            link.title.trim() === domain ||
            link.title.includes('يرجى زيارة فيسبوك لاستكشاف'));
        const nextTitle = shouldReplaceTitle ? preview.title : link.title;

        if (nextImg !== link.img || nextTitle !== link.title) {
          const updated: LinkItem = { ...link, img: nextImg, title: nextTitle };
          await putLink(updated);
          updatedMap.set(link.id, updated);
          updatedCount += 1;
        }
      } catch {
        // Continue sequentially with the next link
      }
      onProgress(i + 1, targets.length);
    }

    if (updatedMap.size > 0) {
      setLinks((prev) => prev.map((l) => updatedMap.get(l.id) || l));
    }
    return updatedCount;
  };

  const handleRemoveDuplicates = async (): Promise<number> => {
    const groups = new Map<string, LinkItem[]>();
    for (const l of links) {
      const key = normalizeUrl(l.url);
      if (!key) continue;
      const list = groups.get(key) || [];
      list.push(l);
      groups.set(key, list);
    }

    const toDeleteIds = new Set<string>();
    for (const group of groups.values()) {
      if (group.length <= 1) continue;
      const sorted = [...group].sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        const imgDiff = Number(Boolean(b.img)) - Number(Boolean(a.img));
        if (imgDiff !== 0) return imgDiff;
        return (a.ts || 0) - (b.ts || 0);
      });
      for (let i = 1; i < sorted.length; i += 1) {
        toDeleteIds.add(sorted[i].id);
      }
    }

    if (toDeleteIds.size === 0) return 0;

    for (const id of toDeleteIds) {
      const doomed = links.find((l) => l.id === id);
      await deleteLinkFromDB(id);
      if (doomed) {
        const localId = getLocalMediaIdFromUrl(doomed.url);
        const stillUsed = links.some((l) => !toDeleteIds.has(l.id) && l.url === doomed.url);
        if (localId && !stillUsed) {
          void deleteLocalMediaBlob(localId).catch(() => {});
        }
      }
    }
    setLinks((prev) => prev.filter((l) => !toDeleteIds.has(l.id)));
    return toDeleteIds.size;
  };

  return (
    <div id="top" className="min-h-screen th-page flex flex-col">
      {selectedFolder === null && (
        <header className="sticky top-0 z-30 h-13 th-header overflow-x-hidden">
          <div className="max-w-2xl mx-auto h-full px-2.5 sm:px-4 flex items-center justify-between gap-1.5 min-w-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setHomeSearch('');
                setHomeSearchOpen(false);
                goBackToCollections();
              }}
              className="min-h-[34px] px-2.5 sm:px-3 rounded-full th-header-pill text-[13.5px] sm:text-[14px] font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Bookmark className="w-3.5 h-3.5 fill-current shrink-0 th-header-pill-icon" />
              <span>shareLink</span>
            </a>

            <div className="flex items-center gap-0 sm:gap-0.5 shrink-0">
              {prefs.homeLayout === 'classic' ? (
                <>
                  <button
                    type="button"
                    onClick={handleOpenNewLink}
                    aria-label={t.saveNewLink}
                    title={t.saveLinkShort}
                    className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Plus className="w-[18px] h-[18px]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingFolder(null);
                      setFolderModalParentId(null);
                      setFolderModalOpen(true);
                    }}
                    aria-label={t.createNewCollection}
                    title={t.newCollectionShort}
                    className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <FolderPlus className="w-[18px] h-[18px]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSharePayload(null);
                      setShareSheetOpen(true);
                    }}
                    aria-label={t.pasteShare}
                    title={t.pasteShare}
                    className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Share2 className="w-[18px] h-[18px]" />
                  </button>

                  {playQueueItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPlayQueueModalOpen(true)}
                      aria-label={t.openQueueAria(playQueueItems.length)}
                      title={t.playQueueTitle}
                      className="relative w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ListVideo className="w-[18px] h-[18px]" />
                      <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none flex items-center justify-center tabular-nums">
                        <WesternDigits text={playQueueItems.length} />
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setHomeSearchOpen((prev) => !prev)}
                    aria-label={t.search}
                    title={t.search}
                    className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Search className="w-[18px] h-[18px]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setBackupModalOpen(true)}
                    aria-label={t.settingsTitle}
                    title={t.settingsTitle}
                    className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Settings className="w-[18px] h-[18px]" />
                  </button>
                </>
              ) : (
                <>
                  {links.length > 0 && (
                    <button
                      type="button"
                      onClick={pickRandomLink}
                      aria-label={t.randomLinkBtn}
                      title={t.randomLinkTitle}
                      className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Shuffle className="w-[18px] h-[18px]" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHomeSearchOpen((prev) => !prev)}
                    aria-label={t.search}
                    title={t.search}
                    className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Search className="w-[18px] h-[18px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBackupModalOpen(true)}
                    aria-label={t.settingsTitle}
                    title={t.settingsTitle}
                    className="w-9 h-9 rounded-full th-header-btn flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Settings className="w-[18px] h-[18px]" />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>
      )}

      {selectedFolder !== null ? (
        <main className="flex-1 w-full">
          <CollectionDetailView
            folder={currentFolder}
            isAllView={selectedFolder === 'all'}
            isFavoritesView={selectedFolder === 'favorites'}
            isContinueView={selectedFolder === 'continue'}
            breadcrumbs={currentBreadcrumbs}
            childFolders={currentChildFolders}
            links={filteredDetailLinks}
            folders={hierarchicalFolders}
            folderMap={folderMap}
            folderCounts={aggregateLinkCounts}
            subFolderCounts={subFolderCounts}
            folderThumbnails={folderThumbnails}
            fallbackFolder={fallbackFolder}
            searchQuery={detailSearch}
            sortOrder={sortOrder}
            onSearchChange={setDetailSearch}
            onSortChange={setSortOrder}
            onBack={() => {
              if (currentFolder?.parentId && folderMap[currentFolder.parentId]) {
                openFolderView(currentFolder.parentId);
              } else {
                goBackToCollections();
              }
            }}
            onOpenFolder={openFolderView}
            onAddSubFolder={(parentId) => {
              setEditingFolder(null);
              setFolderModalParentId(parentId);
              setFolderModalOpen(true);
            }}
            onAddLink={handleOpenNewLink}
            onPasteShare={() => {
              setSharePayload(null);
              setShareSheetOpen(true);
            }}
            onEditFolder={(folder) => {
              setEditingFolder(folder);
              setFolderModalParentId(folder.parentId || null);
              setFolderModalOpen(true);
            }}
            onDeleteFolder={(folder) => setConfirmState({ type: 'folder', item: folder })}
            onEditLink={handleEditLink}
            onMoveLink={(link, targetFolderId) => void handleMoveLink(link, targetFolderId)}
            onDeleteLink={(item) => setConfirmState({ type: 'link', item })}
            onTogglePinFolder={(f) => void handleTogglePinFolder(f)}
            onTogglePinLink={(l) => void handleTogglePinLink(l)}
            onToggleWatchedLink={(l) => void handleToggleWatchedLink(l)}
            onToggleFavoriteLink={(l) => void handleToggleFavoriteLink(l)}
            onToggleLockFolder={handleToggleLockFolder}
            onRelockFolder={handleRelockFolder}
            onRefreshLinkPreview={(item) => handleRefreshLinkPreview(item)}
            onPlayVideo={handlePlayVideo}
            onPreviewImage={(item) => setLightboxLink(item)}
            onSyncPlaylist={(f) => {
              setSyncTargetFolder(f);
              setPlaylistInitialUrl(f.sourcePlaylistUrl || '');
              setPlaylistModalOpen(true);
            }}
            onAddMultipleLocalFiles={() => void handleTriggerBatchLocalFiles()}
            onBulkMove={(ids, targetId) => void handleBulkMove(ids, targetId)}
            onBulkFavorite={(ids) => void handleBulkFavorite(ids)}
            onBulkWatched={(ids) => void handleBulkWatched(ids)}
            onBulkAddTag={(ids, tag) => void handleBulkAddTag(ids, tag)}
            onBulkDelete={(ids) => void handleBulkDelete(ids)}
            playQueueIds={playQueueIdSet}
            onToggleQueueLink={handleToggleQueueLink}
            onBulkAddToQueue={handleBulkAddToQueue}
            onOpenPlayQueue={() => setPlayQueueModalOpen(true)}
          />
        </main>
      ) : (
        <main
          className={`flex-1 max-w-2xl w-full mx-auto pt-1 ${
            prefs.homeLayout !== 'classic' ? 'pb-28' : 'pb-6'
          }`}
        >
          {loadError ? (
            <div className="mx-3 mt-4 bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center">
              <p className="text-[15px] text-rose-700 mb-3">{loadError}</p>
              <button
                type="button"
                onClick={() => void refreshFromDB()}
                className="min-h-[42px] px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.retry}
              </button>
            </div>
          ) : loading ? (
            <div className="space-y-3 px-3 pt-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="h-24 rounded-xl bg-neutral-100 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {homeSearchOpen && (
                <div className="px-3 sm:px-4 pt-2 pb-2 space-y-2">
                  <div className="relative">
                    <Search
                      className={`w-4 h-4 th-muted absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        isRTL ? 'right-3.5' : 'left-3.5'
                      }`}
                    />
                    <input
                      type="search"
                      autoFocus
                      value={homeSearch}
                      onChange={(e) => setHomeSearch(e.target.value)}
                      placeholder={t.searchPlaceholderHome}
                      aria-label={t.searchLabelHome}
                      className="w-full h-11 pr-10 pl-10 rounded-full th-input border border-transparent text-[15px] focus:outline-none"
                    />
                    {homeSearch && (
                      <button
                        type="button"
                        onClick={() => setHomeSearch('')}
                        aria-label={t.clearSearch}
                        className={`absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center th-muted hover:bg-black/10 cursor-pointer ${
                          isRTL ? 'left-2' : 'right-2'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <PWAInstallButton />
                </div>
              )}

              {homeSearchResults ? (
                <div className="space-y-4">
                  {homeSearchResults.matchedFolders.length > 0 && (
                    <CollectionsHome
                      folders={homeSearchResults.matchedFolders}
                      allFolders={folders}
                      totalLinksCount={links.length}
                      latestGlobalThumb={latestGlobalThumb}
                      linkCountsByFolder={aggregateLinkCounts}
                      subFolderCounts={subFolderCounts}
                      folderThumbnails={folderThumbnails}
                      showAllRow={false}
                      showParentPath
                      onOpenFolder={openFolderView}
                      onOpenNewFolder={() => {
                        setEditingFolder(null);
                        setFolderModalParentId(null);
                        setFolderModalOpen(true);
                      }}
                      onAddSubFolder={(parentId) => {
                        setEditingFolder(null);
                        setFolderModalParentId(parentId);
                        setFolderModalOpen(true);
                      }}
                      onEditFolder={(folder) => {
                        setEditingFolder(folder);
                        setFolderModalParentId(folder.parentId || null);
                        setFolderModalOpen(true);
                      }}
                      onDeleteFolder={(folder) => setConfirmState({ type: 'folder', item: folder })}
                      onTogglePinFolder={(folder) => void handleTogglePinFolder(folder)}
                      onToggleLockFolder={handleToggleLockFolder}
                      unlockedFolderIds={unlockedFolderIds}
                    />
                  )}

                  {(() => {
                    const allMatched = homeSearchResults.matchedLinks;
                    const counts: Partial<Record<Exclude<LinkSourceId, 'all'>, number>> = {};
                    for (const l of allMatched) {
                      const src = getLinkSource(l.url);
                      counts[src] = (counts[src] || 0) + 1;
                    }
                    const present = SOURCE_ORDER.filter((src) => (counts[src] || 0) > 0);
                    const filteredMatched =
                      homeSourceFilter === 'all'
                        ? allMatched
                        : allMatched.filter((l) => getLinkSource(l.url) === homeSourceFilter);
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
                    const isGrid = prefs.viewMode === 'grid';

                    return (
                      <section aria-label={t.matchingLinksTitle(filteredMatched.length)}>
                        <h2 className="px-4 py-1.5 text-[14px] font-bold th-muted tabular-nums">
                          <WesternDigits text={t.matchingLinksTitle(filteredMatched.length)} />
                        </h2>
                        {(present.length >= 2 || homeSourceFilter !== 'all') && (
                          <div className="px-3 sm:px-4 pb-2 flex items-center gap-1.5 overflow-x-auto">
                            {(['all', ...present] as LinkSourceId[]).map((src) => {
                              const active = homeSourceFilter === src;
                              const count = src === 'all' ? allMatched.length : counts[src] || 0;
                              return (
                                <button
                                  key={src}
                                  type="button"
                                  onClick={() => setHomeSourceFilter(src)}
                                  aria-pressed={active}
                                  className={`min-h-[32px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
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
                        {filteredMatched.length === 0 ? (
                          <div className="px-6 py-8 text-center text-[15px] th-muted">
                            {t.noMatchingLinks}
                          </div>
                        ) : (() => {
                          const searchPageSize =
                            prefs.pageSize === 0
                              ? Math.max(1, filteredMatched.length)
                              : prefs.pageSize;
                          const searchTotalPages = Math.max(
                            1,
                            Math.ceil(filteredMatched.length / searchPageSize)
                          );
                          const safeSearchPage = Math.min(homeSearchPage, searchTotalPages - 1);
                          const searchStart = safeSearchPage * searchPageSize;
                          const pagedMatches = filteredMatched.slice(
                            searchStart,
                            searchStart + searchPageSize
                          );
                          const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
                          const NextIcon = isRTL ? ChevronLeft : ChevronRight;

                          return (
                            <>
                              <div
                                className={
                                  isGrid
                                    ? 'mc-card-grid grid grid-cols-2 gap-2.5 px-3 sm:px-4 pt-1'
                                    : 'mc-list-stack flex flex-col'
                                }
                              >
                                {pagedMatches.map((link) => (
                                  <LinkCard
                                    key={link.id}
                                    link={link}
                                    folder={folderMap[link.folderId] || fallbackFolder}
                                    folders={hierarchicalFolders}
                                    showFolderName
                                    layout={isGrid ? 'grid' : 'list'}
                                    onEdit={handleEditLink}
                                    onMove={(item, targetId) => void handleMoveLink(item, targetId)}
                                    onDelete={(item) => setConfirmState({ type: 'link', item })}
                                    onTogglePin={(item) => void handleTogglePinLink(item)}
                                    onToggleWatched={(item) => void handleToggleWatchedLink(item)}
                                    onToggleFavorite={(item) => void handleToggleFavoriteLink(item)}
                                    onRefreshPreview={(item) => handleRefreshLinkPreview(item)}
                                    onPlayVideo={(item) => handlePlayVideo(item)}
                                    onPreviewImage={(item) => setLightboxLink(item)}
                                    inQueue={playQueueIdSet.has(link.id)}
                                    onToggleQueue={handleToggleQueueLink}
                                  />
                                ))}
                              </div>
                              {searchTotalPages > 1 && (
                                <div className="flex items-center justify-between gap-3 px-4 py-3 mt-1 border-t th-border">
                                  <button
                                    type="button"
                                    disabled={safeSearchPage === 0}
                                    onClick={() => {
                                      setHomeSearchPage((p) => Math.max(0, p - 1));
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
                                        searchStart + 1,
                                        Math.min(searchStart + searchPageSize, filteredMatched.length),
                                        filteredMatched.length
                                      )}
                                    />
                                  </span>
                                  <button
                                    type="button"
                                    disabled={safeSearchPage >= searchTotalPages - 1}
                                    onClick={() => {
                                      setHomeSearchPage((p) =>
                                        Math.min(searchTotalPages - 1, p + 1)
                                      );
                                      window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                    className="min-h-[38px] px-3.5 rounded-full th-pill disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
                                  >
                                    <span>{t.next}</span>
                                    <NextIcon className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </section>
                    );
                  })()}
                </div>
              ) : activeHomeChip !== 'all' ? (
                <div className="space-y-2.5">
                  <div className="px-3 sm:px-4 pt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {HOME_FILTER_ORDER.map((filterId) => {
                      const active = activeHomeChip === filterId;
                      const label =
                        filterId === 'all'
                          ? t.sourceAll
                          : filterId === 'youtube'
                            ? t.sourceYoutube
                            : filterId === 'facebook'
                              ? t.sourceFacebook
                              : filterId === 'instagram'
                                ? t.sourceInstagram
                                : filterId === 'tiktok'
                                  ? t.sourceTiktok
                                  : filterId === 'local'
                                    ? t.filterLocal
                                    : filterId === 'images'
                                      ? t.filterImages
                                      : filterId === 'unwatched'
                                        ? t.filterUnwatched
                                        : t.sourceOther;
                      return (
                        <button
                          key={filterId}
                          type="button"
                          onClick={() => setActiveHomeChip(filterId)}
                          className={`min-h-[34px] px-3.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            active ? 'th-cta shadow-sm' : 'th-pill'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {filteredHomeChipLinks.length === 0 ? (
                    <div className="px-6 py-12 text-center text-[15px] th-muted">
                      {t.noMatchingLinks}
                    </div>
                  ) : (
                    <div
                      className={
                        prefs.viewMode === 'grid'
                          ? 'mc-card-grid grid grid-cols-2 gap-2.5 px-3 sm:px-4 pt-1'
                          : 'mc-list-stack flex flex-col'
                      }
                    >
                      {filteredHomeChipLinks.map((link) => (
                        <LinkCard
                          key={link.id}
                          link={link}
                          folder={folderMap[link.folderId] || fallbackFolder}
                          folders={hierarchicalFolders}
                          showFolderName
                          layout={prefs.viewMode === 'grid' ? 'grid' : 'list'}
                          onEdit={handleEditLink}
                          onMove={(item, targetId) => void handleMoveLink(item, targetId)}
                          onDelete={(item) => setConfirmState({ type: 'link', item })}
                          onTogglePin={(item) => void handleTogglePinLink(item)}
                          onToggleWatched={(item) => void handleToggleWatchedLink(item)}
                          onToggleFavorite={(item) => void handleToggleFavoriteLink(item)}
                          onRefreshPreview={(item) => handleRefreshLinkPreview(item)}
                          onPlayVideo={(item) => handlePlayVideo(item)}
                          onPreviewImage={(item) => setLightboxLink(item)}
                          inQueue={playQueueIdSet.has(link.id)}
                          onToggleQueue={handleToggleQueueLink}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {(() => {
                    void backupBannerTick;
                    if (!isBackupReminderDue(links.length)) return null;
                    return (
                      <div className="mx-3 sm:mx-4 mt-2.5 mb-1 px-3 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-medium th-text leading-snug min-w-0 truncate">
                          {t.backupReminderOverdue}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setBackupModalOpen(true)}
                            className="min-h-[30px] px-3 rounded-full th-cta text-[11.5px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            {t.backupNowBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              snoozeBackupReminder(7);
                              setBackupBannerTick((n) => n + 1);
                            }}
                            className="min-h-[30px] px-2.5 rounded-full th-pill text-[11.5px] font-medium cursor-pointer whitespace-nowrap"
                          >
                            {t.remindLaterBtn}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                  <CollectionsHome
                  folders={rootFolders}
                  allFolders={folders}
                  totalLinksCount={links.length}
                  favoriteLinksCount={favoriteLinks.length}
                  continueLinksCount={continueLinks.length}
                  continueLinks={continueLinks}
                  trashCount={trashedFolders.length + trashedLinks.length}
                  newThisWeekCount={homeStats.newThisWeekCount}
                  unwatchedCount={homeStats.unwatchedCount}
                  totalLocalBytes={homeStats.totalLocalBytes}
                  activeHomeFilter={activeHomeChip}
                  onSelectHomeFilter={(chip) => setActiveHomeChip(chip)}
                  onOpenRandomLink={pickRandomLink}
                  onPlayContinueLink={(item) => handlePlayVideo(item, continueLinks)}
                  latestGlobalThumb={latestGlobalThumb}
                  latestFavoriteThumb={latestFavoriteThumb}
                  latestContinueThumb={latestContinueThumb}
                  linkCountsByFolder={aggregateLinkCounts}
                  subFolderCounts={subFolderCounts}
                  folderThumbnails={folderThumbnails}
                  folderCollages={folderCollages}
                  onOpenFolder={openFolderView}
                  onOpenTrash={() => setTrashModalOpen(true)}
                  onOpenNewFolder={() => {
                    setEditingFolder(null);
                    setFolderModalParentId(null);
                    setFolderModalOpen(true);
                  }}
                  onAddSubFolder={(parentId) => {
                    setEditingFolder(null);
                    setFolderModalParentId(parentId);
                    setFolderModalOpen(true);
                  }}
                  onEditFolder={(folder) => {
                    setEditingFolder(folder);
                    setFolderModalParentId(folder.parentId || null);
                    setFolderModalOpen(true);
                  }}
                  onDeleteFolder={(folder) => setConfirmState({ type: 'folder', item: folder })}
                  onTogglePinFolder={(folder) => void handleTogglePinFolder(folder)}
                  onToggleLockFolder={handleToggleLockFolder}
                  onReorderFolders={(ids) => void handleReorderFolders(ids)}
                  unlockedFolderIds={unlockedFolderIds}
                />
                </>
              )}
            </div>
          )}
        </main>
      )}

      <LinkModal
        isOpen={linkModalOpen}
        editingLink={editingLink}
        folders={hierarchicalFolders}
        availableTags={allTags}
        defaultFolderId={selectedFolder || 'gen'}
        onClose={() => setLinkModalOpen(false)}
        onSwitchToExisting={(existing) => setEditingLink(existing)}
        onDelete={(item) => setConfirmState({ type: 'link', item })}
        onOpenPlaylistImport={(initialUrl) => {
          setPlaylistInitialUrl(initialUrl);
          setPlaylistModalOpen(true);
        }}
        onSave={async (data) => {
          await handleSaveLink(data);
        }}
      />

      <PlaylistImportModal
        isOpen={playlistModalOpen}
        initialUrl={playlistInitialUrl}
        syncTargetFolder={syncTargetFolder}
        folders={hierarchicalFolders}
        existingLinks={links}
        defaultFolderId={selectedFolder || 'gen'}
        onClose={() => {
          setPlaylistModalOpen(false);
          setPlaylistInitialUrl('');
          setSyncTargetFolder(null);
        }}
        onImport={handleImportYouTubePlaylist}
      />

      <FolderModal
        isOpen={folderModalOpen}
        editingFolder={editingFolder}
        folders={hierarchicalFolders}
        defaultParentId={folderModalParentId}
        onClose={() => setFolderModalOpen(false)}
        onSave={handleSaveFolder}
      />

      <BackupModal
        isOpen={backupModalOpen}
        folders={folders}
        links={links}
        onClose={() => {
          setBackupModalOpen(false);
          setBackupBannerTick((n) => n + 1);
        }}
        onImport={handleImportBackup}
        onFetchMissingPreviews={handleFetchMissingPreviews}
        onRemoveDuplicates={handleRemoveDuplicates}
        onOpenLockModal={(mode, targetFolder) =>
          setLockModalState({
            mode,
            targetFolder,
            ...(mode === 'unlock' && targetFolder ? { pendingAction: 'unlock-setting' as const } : {}),
          })
        }
        onLockAppNow={() => {
          setBackupModalOpen(false);
          setAppLocked(true);
        }}
        trashCount={trashedFolders.length + trashedLinks.length}
        onOpenTrash={() => setTrashModalOpen(true)}
        onOpenBrokenLinks={() => setBrokenLinksModalOpen(true)}
        onDeleteLocalLink={async (targetLink) => {
          const mediaId = getLocalMediaIdFromUrl(targetLink.url);
          if (mediaId) {
            await deleteLocalMediaBlob(mediaId).catch(() => {});
          }
          if (targetLink.url.toLowerCase().startsWith('android-local://')) {
            const fname = targetLink.url.slice('android-local://'.length).split('?')[0];
            window.ShareLinkNative?.deleteInternalMediaFile?.(fname);
          }
          await deleteLinkFromDB(targetLink.id);
          setLinks((prev) => prev.filter((l) => l.id !== targetLink.id));
        }}
      />

      <BrokenLinksModal
        isOpen={brokenLinksModalOpen}
        links={links}
        folderMap={folderMap}
        onClose={() => setBrokenLinksModalOpen(false)}
        onMoveLinksToTrash={handleBulkDelete}
      />

      <PlayQueueModal
        isOpen={playQueueModalOpen}
        items={playQueueItems}
        folderMap={folderMap}
        onClose={() => setPlayQueueModalOpen(false)}
        onPlayFrom={(item) => handlePlayVideo(item, playQueueItems)}
        onMoveItem={handleMoveQueueItem}
        onRemoveItem={handleRemoveFromQueue}
        onClearAll={handleClearQueue}
      />

      <TrashModal
        isOpen={trashModalOpen}
        trashedFolders={trashedFolders}
        trashedLinks={trashedLinks}
        onClose={() => setTrashModalOpen(false)}
        onRestoreFolder={(f) => void handleRestoreFolderFromTrash(f)}
        onRestoreLink={(l) => void handleRestoreLinkFromTrash(l)}
        onDeleteFolderForever={(f) => void handleDeleteFolderForever(f)}
        onDeleteLinkForever={(l) => void handleDeleteLinkForever(l)}
        onEmptyTrash={() => void handleEmptyTrash()}
      />

      <ShareTargetSheet
        isOpen={shareSheetOpen}
        initialPayload={sharePayload}
        folders={hierarchicalFolders}
        linkCountsByFolder={aggregateLinkCounts}
        folderThumbnails={folderThumbnails}
        totalLinksCount={links.length}
        onClose={() => {
          setShareSheetOpen(false);
          setSharePayload(null);
        }}
        onCreateFolder={() => {
          setEditingFolder(null);
          setFolderModalParentId(
            selectedFolder && selectedFolder !== 'all' && selectedFolder !== 'favorites'
              ? selectedFolder
              : null
          );
          setFolderModalOpen(true);
        }}
        onSwitchToExisting={(existing) => {
          setShareSheetOpen(false);
          setSharePayload(null);
          setEditingLink(existing);
          setLinkModalOpen(true);
        }}
        onImportPlaylist={(playlistUrl) => {
          setShareSheetOpen(false);
          setSharePayload(null);
          setSyncTargetFolder(null);
          setPlaylistInitialUrl(playlistUrl);
          setPlaylistModalOpen(true);
        }}
        onSaveToFolder={async ({
          url,
          title,
          folderId,
          note,
          img,
          favorite,
          localImageUri,
          mediaType,
          mediaMime,
          mediaSize,
          mediaFileName,
        }) => {
          const saved = await handleSaveLink({
            url,
            title,
            folderId,
            note,
            img,
            favorite,
            localImageUri,
            mediaType,
            mediaMime,
            mediaSize,
            mediaFileName,
          });
          const targetName = folderMap[folderId]?.name || t.collectionFallback;
          showToast(t.toastLinkSaved(targetName));
          if (!img && !isLocalMediaUrl(url)) {
            void handleRefreshLinkPreview(saved, true);
          }
        }}
        onSaveMultipleToFolder={async (items, folderId, onProgress) => {
          const baseTs = Date.now();
          for (let i = 0; i < items.length; i += 1) {
            const it = items[i];
            const nextLink: LinkItem = {
              id: `l_${baseTs}_${i}_${Math.random().toString(36).slice(2, 6)}`,
              url: stripTrackingParams(it.url),
              title: it.title,
              folderId,
              note: it.note,
              img: it.img,
              ts: baseTs + i,
              favorite: it.favorite,
              ...(it.localImageUri ? { localImageUri: it.localImageUri } : {}),
              ...(it.mediaType ? { mediaType: it.mediaType } : {}),
              ...(it.mediaMime ? { mediaMime: it.mediaMime } : {}),
              ...(typeof it.mediaSize === 'number' ? { mediaSize: it.mediaSize } : {}),
              ...(it.mediaFileName ? { mediaFileName: it.mediaFileName } : {}),
            };
            await putLink(nextLink);
            setLinks((prev) => [nextLink, ...prev].sort((a, b) => (b.ts || 0) - (a.ts || 0)));
            onProgress(i + 1, items.length);
          }
          const targetName = folderMap[folderId]?.name || t.collectionFallback;
          showToast(t.toastLinkSaved(targetName));
        }}
      />

      <ConfirmModal
        isOpen={Boolean(confirmState)}
        isBusy={isDeleting}
        title={
          confirmState?.type === 'folder'
            ? t.confirmDeleteFolderTitle
            : t.confirmDeleteLinkTitle
        }
        message={
          confirmState?.type === 'folder'
            ? t.confirmDeleteFolderMsg((confirmState.item as Folder).name)
            : t.confirmDeleteLinkMsg(
                (confirmState?.item as LinkItem | undefined)?.title || ''
              )
        }
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!isDeleting) setConfirmState(null);
        }}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed z-40 flex items-center gap-2.5 rounded-full th-toast px-4 py-2.5 text-sm font-medium shadow-xl max-w-[calc(100vw-2rem)] transition-[bottom] duration-200 ${
            selectedFolder === null && prefs.homeLayout !== 'classic'
              ? 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))]'
              : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]'
          } ${isRTL ? 'left-4' : 'right-4'}`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toastMessage}</span>
          {undoPayload && (
            <button
              type="button"
              onClick={() => void handleUndoDelete()}
              className="px-2.5 py-1 rounded-full border border-current/35 hover:opacity-80 text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-opacity"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.undoBtn}</span>
            </button>
          )}
        </div>
      )}

      <VideoPlayerModal
        link={activeVideoLink}
        queue={activeVideoQueue}
        onSelectQueueItem={(nextItem) => setActiveVideoLink(nextItem)}
        onSaveProgress={handleSaveProgress}
        onSaveTimestamps={handleSaveTimestamps}
        onClose={() => {
          setActiveVideoLink(null);
          setActiveVideoQueue([]);
        }}
      />

      <LockModal
        isOpen={Boolean(lockModalState)}
        mode={lockModalState?.mode || 'unlock'}
        targetName={lockModalState?.targetFolder?.name || ''}
        targetFolder={lockModalState?.targetFolder}
        onClose={() => setLockModalState(null)}
        onSuccess={(folderLockUpdate) => {
          const current = lockModalState;
          setLockModalState(null);
          if (!current) return;
          if (current.mode === 'setup' || current.mode === 'change') {
            showToast(t.toastPinSaved);
            if (current.pendingAction === 'lock-folder' && current.targetFolder) {
              void applyLockFolder(current.targetFolder, true);
            }
          } else if (current.mode === 'remove') {
            showToast(t.toastPinRemoved);
          } else if (current.mode === 'setup-pattern' || current.mode === 'change-pattern') {
            showToast(t.patternSavedToast);
          } else if (current.mode === 'remove-pattern') {
            showToast(t.patternRemovedToast);
          } else if (current.mode === 'setup-folder' && current.targetFolder && folderLockUpdate) {
            const updated: Folder = {
              ...current.targetFolder,
              locked: true,
              lockSalt: folderLockUpdate.lockSalt,
              lockHash: folderLockUpdate.lockHash,
            };
            void putFolder(updated).then(() => {
              setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
              setUnlockedFolderIds((prev) => {
                const next = new Set(prev);
                next.delete(updated.id);
                return next;
              });
              if (selectedFolder === updated.id) {
                goBackToCollections();
              }
              showToast(t.toastCollectionLocked);
            });
          } else if (current.mode === 'remove-folder' && current.targetFolder) {
            const updated: Folder = {
              ...current.targetFolder,
              locked: false,
            };
            delete updated.lockSalt;
            delete updated.lockHash;
            void putFolder(updated).then(() => {
              setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
              showToast(t.toastCollectionUnlocked);
            });
          } else if (
            (current.mode === 'unlock' || current.mode === 'unlock-folder') &&
            current.targetFolder
          ) {
            const target = current.targetFolder;
            if (current.pendingAction === 'unlock-setting') {
              void applyLockFolder(target, false);
            } else {
              setUnlockedFolderIds((prev) => new Set(prev).add(target.id));
              openFolderViewDirect(target.id);
            }
          }
        }}
      />

      <input
        ref={batchFileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*"
        onChange={(e) => void handleBatchFileInputChange(e)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Clipboard Quick-Paste Banner */}
      {selectedFolder === null && clipboardOfferUrl && (
        <div
          className={`fixed inset-x-3 z-30 max-w-md mx-auto th-sheet rounded-2xl border th-border p-3 shadow-2xl flex items-center gap-2.5 ${
            prefs.homeLayout !== 'classic' ? 'bottom-20' : 'bottom-4'
          }`}
        >
          <span className="w-9 h-9 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
            <ClipboardPaste className="w-4 h-4" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[12.5px] font-bold th-text truncate">
              {t.clipboardBannerTitle}
            </p>
            <p className="text-[11.5px] th-muted truncate font-mono-ltr">
              {extractDomain(clipboardOfferUrl)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const target = clipboardOfferUrl;
              setClipboardOfferUrl('');
              setSharePayload({ url: target });
              setShareSheetOpen(true);
            }}
            className="min-h-[34px] px-3.5 rounded-full th-cta text-[12.5px] font-semibold shrink-0 cursor-pointer"
          >
            {t.clipboardBannerSaveBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              const norm = normalizeUrl(clipboardOfferUrl);
              if (norm) {
                try {
                  sessionStorage.setItem(`sharelink_clip_dismiss_${norm}`, '1');
                } catch {
                  // Ignore storage error
                }
              }
              setClipboardOfferUrl('');
            }}
            aria-label={t.close}
            className="w-7 h-7 rounded-full th-pill flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Thumb-friendly Bottom Navigation Bar (Modern / Editorial / Bento layouts) */}
      {selectedFolder === null && prefs.homeLayout !== 'classic' && (
        <BottomNavBar
          activeTab={homeSearchOpen ? 'search' : 'home'}
          queueCount={playQueueItems.length}
          onGoHome={() => {
            setHomeSearch('');
            setHomeSearchOpen(false);
            setActiveHomeChip('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onToggleSearch={() => setHomeSearchOpen((prev) => !prev)}
          onOpenQueue={() => setPlayQueueModalOpen(true)}
          onOpenSettings={() => setBackupModalOpen(true)}
          onNewLink={handleOpenNewLink}
          onNewFolder={() => {
            setEditingFolder(null);
            setFolderModalParentId(null);
            setFolderModalOpen(true);
          }}
          onPasteShare={() => {
            setSharePayload(null);
            setShareSheetOpen(true);
          }}
          onImportPlaylist={() => {
            setSyncTargetFolder(null);
            setPlaylistInitialUrl('');
            setPlaylistModalOpen(true);
          }}
        />
      )}

      <ImageLightboxModal
        link={lightboxLink}
        onClose={() => setLightboxLink(null)}
      />

      <QrCodeModal
        link={qrLink}
        onClose={() => setQrLink(null)}
      />

      <RandomLinkModal
        link={randomLink}
        folder={randomLink ? folderMap[randomLink.folderId] : undefined}
        onClose={() => setRandomLink(null)}
        onShuffle={pickRandomLink}
        onOpen={(item) => {
          setRandomLink(null);
          if (isDirectImageUrl(item.url) && !detectVideoUrl(item.url, { mediaType: item.mediaType, mediaMime: item.mediaMime, mediaFileName: item.mediaFileName })) {
            setLightboxLink(item);
          } else if (detectVideoUrl(item.url, { mediaType: item.mediaType, mediaMime: item.mediaMime, mediaFileName: item.mediaFileName })) {
            handlePlayVideo(item);
          } else {
            window.open(item.url, '_blank', 'noopener,noreferrer');
          }
        }}
      />

      <OfflineIndicator />

      {appLocked && <AppLockScreen onUnlock={() => setAppLocked(false)} />}

      <FrostEdgeOverlay />
    </div>
  );
}
