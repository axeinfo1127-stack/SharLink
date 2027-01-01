import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlignLeft,
  AlignRight,
  ArrowUpDown,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Film,
  Fingerprint,
  FolderOpen,
  Globe,
  Grid3X3,
  HardDrive,
  HelpCircle,
  Image as ImageIcon,
  LayoutGrid,
  Link2Off,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Music,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Subtitles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  chooseBackupDir,
  clearSavedBackupDir,
  exportBackupJsonFile,
  getDaysSinceBackup,
  getLastBackupAt,
  getSavedBackupDir,
  isBackupReminderDue,
  isNativeBackupLocationSupported,
  recordBackupCompleted,
  type BackupDirInfo,
} from '../lib/backupExport';
import {
  deleteLocalMediaBlob,
  getLocalMediaIdFromUrl,
  isLocalMediaUrl,
  listAllLocalMediaBlobs,
  normalizeUrl,
} from '../lib/db';
import { LANGUAGE_OPTIONS, useI18n, WesternDigits } from '../lib/i18n';
import { getLinkSource } from '../lib/sources';
import {
  canUseNativeDeviceAuth,
  getAppLockKind,
  hasAppPattern,
  hasAppPin,
  hasFolderCustomPassword,
  isAppLockActive,
  setAppLockKind,
} from '../lib/lock';
import {
  chooseDownloadDir,
  clearSavedDownloadDir,
  getInstalledLinkApps,
  getSavedDownloadDir,
  isNativeDownloadDirSupported,
  isNativeLinkAppsSupported,
  type DownloadDirInfo,
} from '../lib/mediaDownload';
import {
  AUTO_LOCK_DELAY_OPTIONS,
  PAGE_SIZE_OPTIONS,
  SKIP_INTERVAL_OPTIONS,
  YOUTUBE_CAPTION_LANG_OPTIONS,
  usePreferences,
  type ExternalPlayerChoice,
  type FontSizeOption,
  type FontWeightOption,
  type HomeLayout,
  type PlayerSkin,
  type SideAlign,
  type ThumbSizeOption,
  type VideoPlayerMode,
  type ViewModeOption,
  type YouTubeCaptionLang,
} from '../lib/preferences';
import { THEME_OPTIONS, useTheme } from '../lib/theme';
import type { BackupPayload, Folder, LinkItem, SortOrder } from '../types';
import type { LockModalMode } from './LockModal';

interface BackupModalProps {
  isOpen: boolean;
  folders: Folder[];
  links: LinkItem[];
  onClose: () => void;
  onImport: (payload: BackupPayload) => Promise<{ foldersCount: number; linksCount: number }>;
  onFetchMissingPreviews?: (onProgress: (done: number, total: number) => void) => Promise<number>;
  onRemoveDuplicates?: () => Promise<number>;
  onOpenLockModal?: (mode: LockModalMode, targetFolder?: Folder) => void;
  onLockAppNow?: () => void;
  trashCount?: number;
  onOpenTrash?: () => void;
  onOpenBrokenLinks?: () => void;
  onDeleteLocalLink?: (link: LinkItem) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

export function BackupModal({
  isOpen,
  folders,
  links,
  onClose,
  onImport,
  onFetchMissingPreviews,
  onRemoveDuplicates,
  onOpenLockModal,
  onLockAppNow,
  trashCount = 0,
  onOpenTrash,
  onOpenBrokenLinks,
  onDeleteLocalLink,
}: BackupModalProps) {
  const { lang, setLang, t } = useI18n();
  const { theme, setTheme } = useTheme();
  const {
    prefs,
    setFontSize,
    setFontWeight,
    setImageAlign,
    setTextAlign,
    setPageSize,
    setThumbSize,
    setShowDate,
    setShowDomain,
    setDefaultSort,
    setViewMode,
    setVideoPlayerMode,
    setPlayerSkin,
    setHomeLayout,
    setExternalPlayer,
    setExternalLinkApp,
    setYoutubeCaptionLang,
    setSkipSeconds,
    setAutoLockDelaySec,
    resetPreferences,
  } = usePreferences();
  const [otherParamsOpen, setOtherParamsOpen] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [fetchProgress, setFetchProgress] = useState<{ done: number; total: number } | null>(null);
  const [removingDupes, setRemovingDupes] = useState(false);
  const [installedPlayers, setInstalledPlayers] = useState<ExternalPlayerChoice[]>([]);
  const [playersLoaded, setPlayersLoaded] = useState(false);
  const [backupDir, setBackupDir] = useState<BackupDirInfo | null>(() => getSavedBackupDir());
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => getLastBackupAt());
  const [exporting, setExporting] = useState(false);
  const [internalStorage, setInternalStorage] = useState<{
    totalBytes: number;
    fileCount: number;
    sizeByKey: Record<string, number>;
    orphanKeys: string[];
  }>({ totalBytes: 0, fileCount: 0, sizeByKey: {}, orphanKeys: [] });
  const [storageBusy, setStorageBusy] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [lockTick, setLockTick] = useState(0);
  const [downloadDir, setDownloadDir] = useState<DownloadDirInfo | null>(() =>
    getSavedDownloadDir()
  );
  const [installedLinkApps, setInstalledLinkApps] = useState<ExternalPlayerChoice[]>([]);
  const [linkAppsLoaded, setLinkAppsLoaded] = useState(false);
  const hasNativeBackupDir = isNativeBackupLocationSupported();
  const hasNativeDownloadDir = isNativeDownloadDirSupported();
  const hasNativeLinkApps = isNativeLinkAppsSupported();

  const hasNativePlayers =
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.getInstalledVideoPlayers === 'function';

  const loadInstalledPlayers = useCallback(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.ShareLinkNative?.getInstalledVideoPlayers !== 'function'
    ) {
      setInstalledPlayers([]);
      setPlayersLoaded(true);
      return;
    }
    try {
      const raw = window.ShareLinkNative.getInstalledVideoPlayers();
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) {
        setInstalledPlayers([]);
      } else {
        const list: ExternalPlayerChoice[] = [];
        const seen = new Set<string>();
        for (const item of parsed) {
          if (
            item &&
            typeof item === 'object' &&
            typeof (item as Record<string, unknown>).packageName === 'string' &&
            typeof (item as Record<string, unknown>).label === 'string'
          ) {
            const pkg = ((item as Record<string, unknown>).packageName as string).trim();
            const label = ((item as Record<string, unknown>).label as string).trim();
            const activityRaw = (item as Record<string, unknown>).activityName;
            const activityName = typeof activityRaw === 'string' ? activityRaw.trim() : '';
            if (pkg && !seen.has(pkg)) {
              seen.add(pkg);
              list.push({
                packageName: pkg,
                activityName,
                label: label || pkg,
              });
            }
          }
        }
        setInstalledPlayers(list);
      }
    } catch {
      setInstalledPlayers([]);
    } finally {
      setPlayersLoaded(true);
    }
  }, []);

  const refreshInternalStorage = useCallback(async () => {
    const hasNativeStorage =
      typeof window !== 'undefined' &&
      typeof window.ShareLinkNative?.getInternalStorageInfo === 'function';
    if (hasNativeStorage) {
      try {
        const raw = window.ShareLinkNative!.getInternalStorageInfo!();
        const parsed = JSON.parse(raw) as {
          totalBytes?: number;
          fileCount?: number;
          files?: Array<{ name?: string; sizeBytes?: number }>;
        };
        const files = Array.isArray(parsed.files) ? parsed.files : [];
        const referenced = new Set<string>();
        for (const l of links) {
          const u = (l.url || '').trim();
          if (u.toLowerCase().startsWith('android-local://')) {
            const name = u.slice('android-local://'.length).split('?')[0].trim();
            if (name) referenced.add(name);
          }
        }
        const sizeByKey: Record<string, number> = {};
        const orphanKeys: string[] = [];
        for (const f of files) {
          const name = typeof f.name === 'string' ? f.name.trim() : '';
          if (!name) continue;
          const sz = typeof f.sizeBytes === 'number' && Number.isFinite(f.sizeBytes) ? f.sizeBytes : 0;
          sizeByKey[name] = sz;
          if (!referenced.has(name)) {
            orphanKeys.push(name);
          }
        }
        setInternalStorage({
          totalBytes: typeof parsed.totalBytes === 'number' ? parsed.totalBytes : 0,
          fileCount: typeof parsed.fileCount === 'number' ? parsed.fileCount : files.length,
          sizeByKey,
          orphanKeys,
        });
      } catch {
        setInternalStorage({ totalBytes: 0, fileCount: 0, sizeByKey: {}, orphanKeys: [] });
      }
      return;
    }

    try {
      const blobs = await listAllLocalMediaBlobs();
      const referenced = new Set<string>();
      for (const l of links) {
        const id = getLocalMediaIdFromUrl(l.url);
        if (id) referenced.add(id);
      }
      let totalBytes = 0;
      const sizeByKey: Record<string, number> = {};
      const orphanKeys: string[] = [];
      for (const b of blobs) {
        const sz = typeof b.size === 'number' && Number.isFinite(b.size) ? b.size : 0;
        totalBytes += sz;
        sizeByKey[b.id] = sz;
        if (!referenced.has(b.id)) {
          orphanKeys.push(b.id);
        }
      }
      setInternalStorage({
        totalBytes,
        fileCount: blobs.length,
        sizeByKey,
        orphanKeys,
      });
    } catch {
      setInternalStorage({ totalBytes: 0, fileCount: 0, sizeByKey: {}, orphanKeys: [] });
    }
  }, [links]);

  useEffect(() => {
    if (isOpen && prefs.videoPlayerMode === 'external') {
      loadInstalledPlayers();
    }
    if (isOpen && hasNativeBackupDir) {
      setBackupDir(getSavedBackupDir());
    }
    if (isOpen && hasNativeDownloadDir) {
      setDownloadDir(getSavedDownloadDir());
    }
    if (isOpen && hasNativeLinkApps) {
      setInstalledLinkApps(getInstalledLinkApps());
      setLinkAppsLoaded(true);
    }
    if (isOpen) {
      setLastBackupAt(getLastBackupAt());
      setStorageNotice(null);
      void refreshInternalStorage();
    }
  }, [
    isOpen,
    prefs.videoPlayerMode,
    loadInstalledPlayers,
    hasNativeBackupDir,
    hasNativeDownloadDir,
    hasNativeLinkApps,
    refreshInternalStorage,
  ]);

  const storageStats = useMemo(() => {
    if (!isOpen) {
      return { missingThumbsCount: 0, duplicateCount: 0, sizeText: '0 KB' };
    }
    let missingThumbsCount = 0;
    const seen = new Set<string>();
    let duplicateCount = 0;
    for (const l of links) {
      if (!l.img) missingThumbsCount += 1;
      const key = normalizeUrl(l.url);
      if (key) {
        if (seen.has(key)) {
          duplicateCount += 1;
        } else {
          seen.add(key);
        }
      }
    }
    let approxBytes = 0;
    try {
      approxBytes = new Blob([JSON.stringify({ folders, links })]).size;
    } catch {
      approxBytes = JSON.stringify({ folders, links }).length;
    }
    return {
      missingThumbsCount,
      duplicateCount,
      sizeText: formatBytes(approxBytes),
    };
  }, [isOpen, folders, links]);

  const largestLocalLinks = useMemo(() => {
    if (!isOpen) return [] as Array<{ link: LinkItem; sizeBytes: number }>;
    return links
      .filter((l) => isLocalMediaUrl(l.url))
      .map((l) => {
        const u = (l.url || '').trim();
        let sizeBytes = typeof l.mediaSize === 'number' && Number.isFinite(l.mediaSize) ? l.mediaSize : 0;
        if (u.toLowerCase().startsWith('android-local://')) {
          const name = u.slice('android-local://'.length).split('?')[0].trim();
          if (name && internalStorage.sizeByKey[name]) {
            sizeBytes = internalStorage.sizeByKey[name];
          }
        } else {
          const id = getLocalMediaIdFromUrl(u);
          if (id && internalStorage.sizeByKey[id]) {
            sizeBytes = internalStorage.sizeByKey[id];
          }
        }
        return { link: l, sizeBytes };
      })
      .sort((a, b) => b.sizeBytes - a.sizeBytes)
      .slice(0, 5);
  }, [isOpen, links, internalStorage.sizeByKey]);

  const libraryStats = useMemo(() => {
    if (!isOpen || links.length === 0) {
      return {
        totalLinks: 0,
        watchedCount: 0,
        watchedPct: 0,
        platformRows: [] as Array<{ key: string; label: string; count: number; pct: number; color: string }>,
        topCollections: [] as Array<{ id: string; name: string; icon: string; count: number; pct: number; color: string }>,
      };
    }
    const countsBySource: Record<string, number> = {};
    const countsByFolder: Record<string, number> = {};
    let watchedCount = 0;

    for (const l of links) {
      if (l.watched) watchedCount += 1;
      countsByFolder[l.folderId] = (countsByFolder[l.folderId] || 0) + 1;
      const src = isLocalMediaUrl(l.url) ? 'local' : getLinkSource(l.url);
      countsBySource[src] = (countsBySource[src] || 0) + 1;
    }

    const sourceMeta: Record<string, { label: string; color: string }> = {
      youtube: { label: t.sourceYoutube, color: '#ef4444' },
      facebook: { label: t.sourceFacebook, color: '#3b82f6' },
      instagram: { label: t.sourceInstagram, color: '#ec4899' },
      tiktok: { label: t.sourceTiktok, color: '#14b8a6' },
      local: { label: t.offlineBadge, color: '#8b5cf6' },
      other: { label: t.sourceOther, color: '#64748b' },
    };

    const platformRows = Object.entries(countsBySource)
      .map(([key, count]) => ({
        key,
        label: sourceMeta[key]?.label || key,
        color: sourceMeta[key]?.color || '#64748b',
        count,
        pct: Math.round((count / links.length) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const maxFolderCount = Math.max(1, ...Object.values(countsByFolder));
    const folderLookup = new Map(folders.map((f) => [f.id, f]));
    const topCollections = Object.entries(countsByFolder)
      .map(([id, count]) => {
        const f = folderLookup.get(id);
        return {
          id,
          name: f?.name || t.collectionFallback,
          icon: f?.icon || '📁',
          color: f?.color || '#3b82f6',
          count,
          pct: Math.round((count / maxFolderCount) * 100),
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totalLinks: links.length,
      watchedCount,
      watchedPct: Math.round((watchedCount / links.length) * 100),
      platformRows,
      topCollections,
    };
  }, [
    isOpen,
    links,
    folders,
    t.sourceYoutube,
    t.sourceFacebook,
    t.sourceInstagram,
    t.sourceTiktok,
    t.offlineBadge,
    t.sourceOther,
    t.collectionFallback,
  ]);

  if (!isOpen) return null;

  const isBusyCleanup = fetchProgress !== null || removingDupes;

  const handleFetchMissing = async () => {
    if (!onFetchMissingPreviews || isBusyCleanup || storageStats.missingThumbsCount === 0) return;
    setStatus(null);
    setFetchProgress({ done: 0, total: storageStats.missingThumbsCount });
    try {
      const updated = await onFetchMissingPreviews((done, total) => {
        setFetchProgress({ done, total });
      });
      setStatus({ type: 'success', text: t.fetchMissingDone(updated) });
    } catch {
      setStatus({ type: 'error', text: t.toastPreviewError });
    } finally {
      setFetchProgress(null);
    }
  };

  const handleRemoveDuplicates = async () => {
    if (!onRemoveDuplicates || isBusyCleanup || storageStats.duplicateCount === 0) return;
    setStatus(null);
    setRemovingDupes(true);
    try {
      const removed = await onRemoveDuplicates();
      setStatus({ type: 'success', text: t.removedDuplicatesDone(removed) });
    } catch {
      setStatus({ type: 'error', text: t.toastDeleteFailed });
    } finally {
      setRemovingDupes(false);
    }
  };

  const handleDeleteLocalMediaLink = async (link: LinkItem) => {
    if (!onDeleteLocalLink || storageBusy) return;
    setStorageBusy(true);
    setStorageNotice(null);
    try {
      await onDeleteLocalLink(link);
      await refreshInternalStorage();
    } catch {
      setStatus({ type: 'error', text: t.toastDeleteFailed });
    } finally {
      setStorageBusy(false);
    }
  };

  const handleCleanOrphans = async () => {
    if (storageBusy || internalStorage.orphanKeys.length === 0) return;
    setStorageBusy(true);
    setStorageNotice(null);
    try {
      const hasNativeClean =
        typeof window !== 'undefined' &&
        typeof window.ShareLinkNative?.cleanOrphanMediaFiles === 'function';
      if (hasNativeClean) {
        const referencedNames: string[] = [];
        for (const l of links) {
          const u = (l.url || '').trim();
          if (u.toLowerCase().startsWith('android-local://')) {
            const name = u.slice('android-local://'.length).split('?')[0].trim();
            if (name) referencedNames.push(name);
          }
        }
        const raw = window.ShareLinkNative!.cleanOrphanMediaFiles!(JSON.stringify(referencedNames));
        const res = JSON.parse(raw) as { deletedCount?: number; freedBytes?: number };
        const deleted = typeof res.deletedCount === 'number' ? res.deletedCount : 0;
        const freed = typeof res.freedBytes === 'number' ? res.freedBytes : 0;
        setStorageNotice(t.storageCleanedToast(deleted, formatBytes(freed)));
      } else {
        let deleted = 0;
        let freed = 0;
        for (const id of internalStorage.orphanKeys) {
          const sz = internalStorage.sizeByKey[id] || 0;
          await deleteLocalMediaBlob(id);
          deleted += 1;
          freed += sz;
        }
        setStorageNotice(t.storageCleanedToast(deleted, formatBytes(freed)));
      }
      await refreshInternalStorage();
    } catch {
      setStatus({ type: 'error', text: t.toastDeleteFailed });
    } finally {
      setStorageBusy(false);
    }
  };

  const handleChooseBackupDir = async () => {
    setStatus(null);
    const chosen = await chooseBackupDir();
    if (chosen) {
      setBackupDir(chosen);
    }
  };

  const handleClearBackupDir = () => {
    clearSavedBackupDir();
    setBackupDir(null);
  };

  const handleExport = async (forceSaveAs = false) => {
    if (exporting) return;
    setStatus(null);
    setExporting(true);
    try {
      const payload: BackupPayload = {
        app: 'shareLink',
        exportedAt: new Date().toISOString(),
        folders,
        links,
      };
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `sharelink-backup-${dateStamp}.json`;
      const jsonContent = JSON.stringify(payload, null, 2);
      const res = await exportBackupJsonFile(fileName, jsonContent, { forceSaveAs });
      if (res.status === 'saved') {
        const now = Date.now();
        recordBackupCompleted(now);
        setLastBackupAt(now);
        setStatus({
          type: 'success',
          text: res.location
            ? t.exportSuccessToLocation(links.length, folders.length, res.location)
            : res.fileName
              ? t.exportSuccessToLocation(links.length, folders.length, res.fileName)
              : t.exportSuccess(links.length, folders.length),
        });
      } else if (res.status === 'error') {
        setStatus({ type: 'error', text: t.exportSaveError });
      }
    } catch {
      setStatus({ type: 'error', text: t.exportSaveError });
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus(null);
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed || (!Array.isArray(parsed.folders) && !Array.isArray(parsed.links))) {
        throw new Error(t.invalidBackupError);
      }
      const res = await onImport(parsed);
      setStatus({
        type: 'success',
        text: t.importSuccess(res.linksCount, res.foldersCount),
      });
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : t.readJsonError,
      });
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setStatus(null);
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full sm:max-w-md th-sheet rounded-3xl sm:rounded-2xl p-5 shadow-2xl max-h-[84vh] overflow-y-auto">
        <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h2 id="backup-modal-title" className="text-[18px] font-bold th-text">
            {t.settingsModalTitle}
          </h2>
          <button
            type="button"
            onClick={() => {
              setStatus(null);
              onClose();
            }}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Themes section */}
        <div className="pb-4 mb-4 border-b th-border">
          <div className="flex items-center gap-2 mb-1">
            <Palette className="w-4 h-4 th-accent-text shrink-0" />
            <h3 className="text-[15px] font-bold th-text">{t.themeSectionTitle}</h3>
          </div>
          <p className="text-[13px] th-muted mb-3">{t.themeSectionDesc}</p>

          <div className="grid grid-cols-2 gap-2">
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.id;
              const swatchBg =
                opt.id === 'glass'
                  ? 'linear-gradient(145deg, #1b2542 0%, #312e81 52%, #0e7490 100%)'
                  : opt.id === 'lavender'
                    ? 'linear-gradient(180deg, #e7d1f1 0%, #f8f4fc 100%)'
                    : opt.id === 'emerald'
                      ? 'linear-gradient(180deg, #09261d 0%, #0d1f19 100%)'
                      : opt.id === 'mobiliscare'
                        ? 'linear-gradient(180deg, #e6f6ec 0%, #f3f6f4 100%)'
                        : opt.id === 'frost'
                          ? 'linear-gradient(155deg, #f2faff 0%, #c8e9fd 55%, #b2ddf8 100%)'
                          : opt.previewBg;
              const swatchBar =
                opt.id === 'gold'
                  ? 'linear-gradient(135deg, #9A6F00, #D4AF37)'
                  : opt.id === 'ice'
                    ? 'linear-gradient(135deg, rgba(255,255,255,0.82), rgba(125,211,252,0.75))'
                    : opt.id === 'glass'
                      ? 'linear-gradient(135deg, rgba(255,255,255,0.34), rgba(125,211,252,0.22))'
                      : opt.id === 'lavender'
                        ? 'linear-gradient(135deg, #cfa0e3, #e6cef2)'
                        : opt.id === 'telegram'
                          ? 'linear-gradient(135deg, #229ed9, #2aabee)'
                          : opt.id === 'instagram'
                            ? 'linear-gradient(135deg, #833ab4, #c13584, #e1306c, #f56040)'
                            : opt.id === 'emerald'
                              ? 'linear-gradient(135deg, #0b3d2e, #0f5132)'
                              : opt.id === 'mobiliscare'
                                ? 'linear-gradient(135deg, #007030, #00a651)'
                                : opt.id === 'frost'
                                  ? 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(186,230,253,0.82) 100%)'
                                  : opt.previewBar;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[54px] px-3 py-2 rounded-xl flex items-center gap-2.5 transition-all cursor-pointer border-2 ${
                    active
                      ? 'border-[var(--th-accent)] th-accent-soft'
                      : 'border-transparent th-pill'
                  }`}
                >
                  {/* Mini authentic app preview swatch */}
                  <span
                    className={`relative w-9 h-9 rounded-lg overflow-hidden shrink-0 border flex flex-col shadow-xs ${
                      opt.id === 'frost'
                        ? 'border-white'
                        : opt.colorScheme === 'dark'
                          ? 'border-white/25'
                          : 'border-black/10'
                    }`}
                    style={{
                      background: swatchBg,
                      ...(opt.id === 'frost'
                        ? { boxShadow: 'inset 0 0 8px rgba(255,255,255,0.9), 0 0 0 1px rgba(14,165,233,0.32)' }
                        : {}),
                    }}
                    aria-hidden="true"
                  >
                    <span
                      className="h-3.5 w-full block"
                      style={{ background: swatchBar }}
                    />
                    <span className="flex-1 flex items-center justify-center gap-1 px-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: opt.previewAccent }}
                      />
                      <span
                        className="h-1.5 flex-1 rounded-full"
                        style={{ backgroundColor: opt.previewSurface }}
                      />
                    </span>
                    {opt.id === 'frost' && (
                      <svg
                        viewBox="0 0 36 36"
                        fill="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        <path
                          d="M36 6 L27 12 L22 10 L17 16"
                          stroke="rgba(3,105,161,0.35)"
                          strokeWidth="2.2"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M36 6 L27 12 L22 10 L17 16"
                          stroke="rgba(255,255,255,0.98)"
                          strokeWidth="1.2"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M0 29 L9 25 L12 31"
                          stroke="rgba(3,105,161,0.28)"
                          strokeWidth="2"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M0 29 L9 25 L12 31"
                          stroke="rgba(255,255,255,0.94)"
                          strokeWidth="1.1"
                          strokeLinejoin="round"
                        />
                        <circle cx="17" cy="16" r="1.4" fill="#ffffff" />
                      </svg>
                    )}
                  </span>

                  <span className="flex-1 min-w-0 text-start text-[13.5px] font-semibold th-text truncate">
                    {t.themeNames[opt.id]}
                  </span>

                  {active && (
                    <span className="w-5 h-5 rounded-full th-accent-bg flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Language selector section */}
        <div className="pb-4 mb-4 border-b th-border">
          <div className="flex items-center gap-2 mb-1">
            <Globe className="w-4 h-4 th-accent-text shrink-0" />
            <h3 className="text-[15px] font-bold th-text">
              {t.languageSectionTitle}
            </h3>
          </div>
          <p className="text-[13px] th-muted mb-3">{t.languageSectionDesc}</p>

          <div className="grid grid-cols-2 gap-2">
            {LANGUAGE_OPTIONS.map((option) => {
              const active = lang === option.code;
              return (
                <button
                  key={option.code}
                  type="button"
                  onClick={() => setLang(option.code)}
                  aria-pressed={active}
                  className={`min-h-[42px] px-3.5 rounded-xl text-[14px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active ? 'th-cta' : 'th-pill'
                  }`}
                >
                  <span dir={option.dir}>{option.nativeLabel}</span>
                  {active ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <span className="text-[11px] font-medium th-muted">
                      {option.shortLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Video playback mode section */}
        <div className="pb-4 mb-4 border-b th-border">
          <div className="flex items-center gap-2 mb-1">
            <Film className="w-4 h-4 th-accent-text shrink-0" />
            <h3 className="text-[15px] font-bold th-text">
              {t.videoPlayerSectionTitle}
            </h3>
          </div>
          <p className="text-[13px] th-muted mb-3">{t.videoPlayerSectionDesc}</p>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'ask', label: t.videoModeAsk, Icon: HelpCircle },
                { id: 'internal', label: t.videoModeInternal, Icon: Play },
                { id: 'external', label: t.videoModeExternal, Icon: Smartphone },
              ] as Array<{ id: VideoPlayerMode; label: string; Icon: typeof Play }>
            ).map(({ id, label, Icon }) => {
              const active = prefs.videoPlayerMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setVideoPlayerMode(id);
                    if (id === 'external') {
                      loadInstalledPlayers();
                    }
                  }}
                  aria-pressed={active}
                  className={`min-h-[54px] px-2 py-2 rounded-xl text-[12px] font-semibold flex flex-col items-center justify-center gap-1 text-center leading-tight transition-colors cursor-pointer ${
                    active ? 'th-cta' : 'th-pill'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {prefs.videoPlayerMode === 'external' && (
            <div className="mt-3">
              {!hasNativePlayers ? (
                <div className="rounded-xl th-pill border th-border px-3 py-2.5 text-[12.5px] th-muted leading-relaxed flex items-start gap-2">
                  <Smartphone className="w-4 h-4 th-accent-text shrink-0 mt-0.5" />
                  <span>{t.playersApkOnlyNote}</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold th-text">
                      {t.installedPlayersTitle}
                    </span>
                    <button
                      type="button"
                      onClick={loadInstalledPlayers}
                      className="min-h-[30px] px-2.5 rounded-lg th-pill text-[11.5px] font-semibold th-accent-text inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span>{t.refreshPlayersBtn}</span>
                    </button>
                  </div>

                  {playersLoaded && installedPlayers.length === 0 ? (
                    <div className="rounded-xl th-pill border th-border px-3 py-2.5 text-[12.5px] th-muted text-center">
                      {t.noPlayersFoundApk}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-52 overflow-y-auto pe-0.5">
                      {installedPlayers.map((player) => {
                        const selected =
                          prefs.externalPlayer?.packageName === player.packageName;
                        return (
                          <button
                            key={player.packageName}
                            type="button"
                            onClick={() => setExternalPlayer(player)}
                            aria-pressed={selected}
                            className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-start transition-all cursor-pointer border-2 ${
                              selected
                                ? 'border-[var(--th-accent)] th-accent-soft'
                                : 'border-transparent th-pill'
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                selected ? 'th-accent-bg' : 'th-surface border th-border th-muted'
                              }`}
                            >
                              <Play className="w-3.5 h-3.5" />
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-[13.5px] font-semibold th-text truncate">
                                {player.label}
                              </span>
                              <span className="block text-[11px] th-muted truncate font-mono-ltr">
                                {player.packageName}
                              </span>
                            </span>
                            {selected && (
                              <span className="inline-flex items-center gap-1 shrink-0">
                                <span className="text-[11px] font-semibold th-accent-text">
                                  {t.defaultPlayerBadge}
                                </span>
                                <span className="w-5 h-5 rounded-full th-accent-bg flex items-center justify-center">
                                  <Check className="w-3 h-3" />
                                </span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Download save folder picker */}
          <div className="mt-4 pt-3.5 border-t th-border space-y-2.5">
            <div className="flex items-center gap-2">
              <Download className="w-3.5 h-3.5 th-accent-text shrink-0" />
              <h4 className="text-[13.5px] font-bold th-text">{t.downloadDirTitle}</h4>
            </div>
            <p className="text-[12px] th-muted leading-snug">{t.downloadDirDesc}</p>
            {!hasNativeDownloadDir ? (
              <div className="rounded-xl th-pill border th-border px-3 py-2 text-[12px] th-muted leading-relaxed flex items-start gap-2">
                <Smartphone className="w-4 h-4 th-accent-text shrink-0 mt-0.5" />
                <span>{t.downloadDirWebNote}</span>
              </div>
            ) : (
              <div className="rounded-xl border th-border th-page p-2.5 space-y-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderOpen className="w-4 h-4 th-accent-text shrink-0" />
                  <span className="text-[12.5px] font-semibold th-text truncate font-mono-ltr">
                    {downloadDir ? downloadDir.name : t.downloadDirDefaultLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void chooseDownloadDir().then((chosen) => {
                        if (chosen) setDownloadDir(chosen);
                      });
                    }}
                    className="flex-1 min-h-[36px] px-3 rounded-xl th-cta text-[12px] font-bold cursor-pointer"
                  >
                    {downloadDir ? t.downloadDirChangeBtn : t.downloadDirChooseBtn}
                  </button>
                  {downloadDir && (
                    <button
                      type="button"
                      onClick={() => {
                        clearSavedDownloadDir();
                        setDownloadDir(null);
                      }}
                      className="min-h-[36px] px-3 rounded-xl th-pill text-[12px] font-semibold cursor-pointer"
                    >
                      {t.downloadDirResetBtn}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Default external link handoff app selector */}
          <div className="mt-4 pt-3.5 border-t th-border space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Send className="w-3.5 h-3.5 th-accent-text shrink-0" />
                <h4 className="text-[13.5px] font-bold th-text truncate">
                  {t.externalLinkAppTitle}
                </h4>
              </div>
              {hasNativeLinkApps && (
                <button
                  type="button"
                  onClick={() => {
                    setInstalledLinkApps(getInstalledLinkApps());
                    setLinkAppsLoaded(true);
                  }}
                  className="min-h-[28px] px-2 rounded-lg th-pill text-[11px] font-semibold th-accent-text inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span>{t.refreshPlayersBtn}</span>
                </button>
              )}
            </div>
            <p className="text-[12px] th-muted leading-snug">{t.externalLinkAppDesc}</p>
            {!hasNativeLinkApps ? (
              <div className="rounded-xl th-pill border th-border px-3 py-2 text-[12px] th-muted leading-relaxed flex items-start gap-2">
                <Smartphone className="w-4 h-4 th-accent-text shrink-0 mt-0.5" />
                <span>{t.externalLinkAppApkOnlyNote}</span>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pe-0.5">
                <button
                  type="button"
                  onClick={() => setExternalLinkApp(null)}
                  aria-pressed={!prefs.externalLinkApp}
                  className={`w-full min-h-[42px] px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 text-start cursor-pointer border-2 ${
                    !prefs.externalLinkApp
                      ? 'border-[var(--th-accent)] th-accent-soft'
                      : 'border-transparent th-pill'
                  }`}
                >
                  <span className="text-[12.5px] font-semibold th-text">
                    {t.externalLinkAppAskLabel}
                  </span>
                  {!prefs.externalLinkApp && (
                    <span className="w-5 h-5 rounded-full th-accent-bg flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
                {linkAppsLoaded && installedLinkApps.length === 0 ? (
                  <div className="rounded-xl th-pill border th-border px-3 py-2 text-[12px] th-muted text-center">
                    {t.externalLinkAppEmpty}
                  </div>
                ) : (
                  installedLinkApps.map((app) => {
                    const selected = prefs.externalLinkApp?.packageName === app.packageName;
                    return (
                      <button
                        key={app.packageName}
                        type="button"
                        onClick={() => setExternalLinkApp(app)}
                        aria-pressed={selected}
                        className={`w-full min-h-[44px] px-3 py-1.5 rounded-xl flex items-center gap-2.5 text-start cursor-pointer border-2 ${
                          selected
                            ? 'border-[var(--th-accent)] th-accent-soft'
                            : 'border-transparent th-pill'
                        }`}
                      >
                        <span className="flex-1 min-w-0">
                          <span className="block text-[12.5px] font-semibold th-text truncate">
                            {app.label}
                          </span>
                          <span className="block text-[10.5px] th-muted truncate font-mono-ltr">
                            {app.packageName}
                          </span>
                        </span>
                        {selected && (
                          <span className="w-5 h-5 rounded-full th-accent-bg flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Default YouTube subtitle language selector */}
          <div className="mt-4 pt-3.5 border-t th-border space-y-2.5">
            <div className="flex items-center gap-2">
              <Subtitles className="w-3.5 h-3.5 th-accent-text shrink-0" />
              <h4 className="text-[13.5px] font-bold th-text">
                {t.subtitlesYouTubeSectionTitle}
              </h4>
            </div>
            <p className="text-[12px] th-muted leading-snug">
              {t.subtitlesYouTubeSectionDesc}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {YOUTUBE_CAPTION_LANG_OPTIONS.map((code: YouTubeCaptionLang) => {
                const label =
                  code === 'off'
                    ? t.subtitlesOff
                    : code === 'app'
                      ? t.subtitlesFollowApp
                      : code === 'ar'
                        ? t.subtitlesLangArabic
                        : code === 'en'
                          ? t.subtitlesLangEnglish
                          : code === 'fr'
                            ? t.subtitlesLangFrench
                            : code === 'es'
                              ? t.subtitlesLangSpanish
                              : t.subtitlesLangGerman;
                const active = prefs.youtubeCaptionLang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setYoutubeCaptionLang(code)}
                    aria-pressed={active}
                    className={`min-h-[38px] px-2.5 rounded-xl text-[12px] font-semibold flex items-center justify-between gap-1.5 cursor-pointer border-2 transition-colors ${
                      active
                        ? 'border-[var(--th-accent)] th-accent-soft th-accent-text'
                        : 'border-transparent th-pill th-text'
                    }`}
                  >
                    <span className="truncate">{label}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] th-muted leading-snug">{t.subtitlesYouTubeNote}</p>
          </div>

          {/* Home screen layout picker (4 themed layouts) */}
          <div className="mt-4 pt-3.5 border-t th-border">
            <div className="flex items-center gap-2 mb-1">
              <LayoutGrid className="w-3.5 h-3.5 th-accent-text shrink-0" />
              <h4 className="text-[13.5px] font-bold th-text">
                {t.homeLayoutSectionTitle}
              </h4>
            </div>
            <p className="text-[12px] th-muted mb-2.5">{t.homeLayoutSectionDesc}</p>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'modern', name: t.homeLayoutModernName, hint: t.homeLayoutModernHint },
                  { id: 'mobiliscare', name: t.homeLayoutMobilisName, hint: t.homeLayoutMobilisHint },
                  { id: 'editorial', name: t.homeLayoutEditorialName, hint: t.homeLayoutEditorialHint },
                  { id: 'bento', name: t.homeLayoutBentoName, hint: t.homeLayoutBentoHint },
                  { id: 'classic', name: t.homeLayoutClassicName, hint: t.homeLayoutClassicHint },
                ] as Array<{ id: HomeLayout; name: string; hint: string }>
              ).map((opt) => {
                const active = prefs.homeLayout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHomeLayout(opt.id)}
                    aria-pressed={active}
                    className={`rounded-xl p-2 text-start transition-all cursor-pointer border-2 flex flex-col gap-1.5 ${
                      opt.id === 'classic' ? 'col-span-2' : ''
                    } ${
                      active
                        ? 'border-[var(--th-accent)] th-accent-soft'
                        : 'border-transparent th-pill hover:border-[var(--th-border)]'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="w-full aspect-[16/10] rounded-lg bg-[var(--th-surface-solid)] border border-[var(--th-border)] overflow-hidden p-1.5 flex flex-col justify-between gap-1"
                      dir="ltr"
                    >
                      {opt.id === 'modern' && (
                        <>
                          <div className="grid grid-cols-3 gap-1">
                            <span className="h-2.5 rounded bg-[var(--th-accent-soft)]" />
                            <span className="h-2.5 rounded bg-[var(--th-border)]" />
                            <span className="h-2.5 rounded bg-[var(--th-border)]" />
                          </div>
                          <div className="flex gap-1 flex-1">
                            <span className="w-3/5 rounded bg-[var(--th-accent-soft)] border border-[var(--th-border)]" />
                            <span className="flex-1 rounded bg-[var(--th-border)]" />
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--th-cta-bg)]/80" />
                        </>
                      )}
                      {opt.id === 'editorial' && (
                        <>
                          <div className="h-6 rounded-md bg-[var(--th-cta-bg)]/75 relative">
                            <span className="absolute bottom-1 left-1 h-1 w-8 rounded bg-white/85" />
                          </div>
                          <div className="h-5 rounded-md bg-[var(--th-accent-soft)] border border-[var(--th-border)] relative">
                            <span className="absolute bottom-1 left-1 h-1 w-6 rounded bg-[var(--th-accent)]" />
                          </div>
                        </>
                      )}
                      {opt.id === 'bento' && (
                        <div className="grid grid-cols-2 grid-rows-2 gap-1 h-full">
                          <span className="col-span-2 rounded bg-[var(--th-cta-bg)]/80" />
                          <span className="rounded bg-[var(--th-accent-soft)] border border-[var(--th-border)]" />
                          <span className="rounded bg-[var(--th-border)]" />
                        </div>
                      )}
                      {opt.id === 'mobiliscare' && (
                        <div className="flex flex-col justify-between h-full gap-1">
                          <div className="h-5 rounded-md bg-gradient-to-r from-[#007030] to-[#00a651] px-1.5 flex items-center justify-between">
                            <span className="h-1.5 w-6 rounded-full bg-white/90" />
                            <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                          </div>
                          <div className="grid grid-cols-4 gap-1 px-0.5">
                            <span className="h-2 rounded-md bg-[var(--th-accent-soft)] border border-[var(--th-border)]" />
                            <span className="h-2 rounded-md bg-[var(--th-border)]" />
                            <span className="h-2 rounded-md bg-[var(--th-border)]" />
                            <span className="h-2 rounded-md bg-[var(--th-border)]" />
                          </div>
                          <div className="h-2.5 rounded-full bg-[var(--th-accent-soft)] border border-[var(--th-border)]" />
                        </div>
                      )}
                      {opt.id === 'classic' && (
                        <div className="flex flex-col justify-between h-full gap-1">
                          <div className="flex items-center gap-1">
                            <span className="w-5 h-3 rounded bg-[var(--th-accent-soft)]" />
                            <span className="h-1.5 flex-1 rounded bg-[var(--th-border)]" />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="w-5 h-3 rounded bg-[var(--th-border)]" />
                            <span className="h-1.5 flex-1 rounded bg-[var(--th-border)]" />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="w-5 h-3 rounded bg-[var(--th-border)]" />
                            <span className="h-1.5 flex-1 rounded bg-[var(--th-border)]" />
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-bold th-text truncate">{opt.name}</div>
                      <div className="text-[11px] th-muted truncate">{opt.hint}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Internal player layout picker (6 themed skins) */}
          <div className="mt-4 pt-3.5 border-t th-border">
            <div className="flex items-center gap-2 mb-1">
              <Sparkles className="w-3.5 h-3.5 th-accent-text shrink-0" />
              <h4 className="text-[13.5px] font-bold th-text">
                {t.playerSkinSectionTitle}
              </h4>
            </div>
            <p className="text-[12px] th-muted mb-2.5">{t.playerSkinSectionDesc}</p>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'modern', name: t.playerSkinModernName, hint: t.playerSkinModernHint },
                  { id: 'spotify', name: t.playerSkinSpotifyName, hint: t.playerSkinSpotifyHint },
                  { id: 'apple', name: t.playerSkinAppleName, hint: t.playerSkinAppleHint },
                  { id: 'youtube', name: t.playerSkinYoutubeName, hint: t.playerSkinYoutubeHint },
                  { id: 'vinyl', name: t.playerSkinVinylName, hint: t.playerSkinVinylHint },
                  { id: 'compact', name: t.playerSkinCompactName, hint: t.playerSkinCompactHint },
                  { id: 'cassette', name: t.playerSkinCassetteName, hint: t.playerSkinCassetteHint },
                  { id: 'cinema', name: t.playerSkinCinemaName, hint: t.playerSkinCinemaHint },
                  { id: 'wave', name: t.playerSkinWaveName, hint: t.playerSkinWaveHint },
                  { id: 'polaroid', name: t.playerSkinPolaroidName, hint: t.playerSkinPolaroidHint },
                ] as Array<{ id: PlayerSkin; name: string; hint: string }>
              ).map((skin) => {
                const active = prefs.playerSkin === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => setPlayerSkin(skin.id)}
                    aria-pressed={active}
                    className={`rounded-xl p-2 text-start transition-all cursor-pointer border-2 flex flex-col gap-1.5 ${
                      active
                        ? 'border-[var(--th-accent)] th-accent-soft'
                        : 'border-transparent th-pill hover:border-[var(--th-border)]'
                    }`}
                  >
                    {/* Live miniature wireframe preview of each player layout */}
                    <div
                      aria-hidden="true"
                      className="w-full aspect-[16/10] rounded-lg bg-[var(--th-surface-solid)] border border-[var(--th-border)] overflow-hidden p-1.5 flex flex-col justify-between relative"
                      dir="ltr"
                    >
                      {skin.id === 'modern' && (
                        <>
                          <div className="w-7 h-5 rounded-md bg-[var(--th-accent-soft)] border border-[var(--th-border)] mx-auto" />
                          <div className="space-y-1">
                            <div className="h-1 w-full rounded-full bg-[var(--th-border)] overflow-hidden">
                              <div className="h-full w-3/5 bg-[var(--th-accent)]" />
                            </div>
                            <div className="flex items-center justify-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--th-border)]" />
                              <span className="w-3 h-3 rounded-full bg-[var(--th-cta-bg)]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--th-border)]" />
                            </div>
                          </div>
                        </>
                      )}
                      {skin.id === 'spotify' && (
                        <>
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 rounded bg-[var(--th-accent)]/25 shrink-0" />
                            <div className="flex-1 space-y-1">
                              <div className="h-1 w-4/5 rounded-full bg-[var(--th-text)]/50" />
                              <div className="h-1 w-1/2 rounded-full bg-[var(--th-border)]" />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="h-[2px] w-full rounded-full bg-[var(--th-border)] overflow-hidden">
                              <div className="h-full w-2/3 bg-[var(--th-accent)]" />
                            </div>
                            <div className="flex items-center justify-between px-0.5">
                              <span className="w-1 h-1 rounded-full bg-[var(--th-accent)]" />
                              <span className="w-3 h-3 rounded-full bg-[var(--th-cta-bg)]" />
                              <span className="w-1 h-1 rounded-full bg-[var(--th-border)]" />
                            </div>
                          </div>
                        </>
                      )}
                      {skin.id === 'apple' && (
                        <div className="h-full rounded-md bg-[var(--th-accent-soft)]/55 p-1 flex flex-col justify-between items-center">
                          <div className="w-6 h-5 rounded-md bg-[var(--th-surface-solid)] shadow-sm" />
                          <div className="w-full h-1.5 rounded-full bg-[var(--th-surface-solid)]/80 overflow-hidden">
                            <div className="h-full w-1/2 rounded-full bg-[var(--th-accent)]" />
                          </div>
                          <div className="w-3/4 h-2.5 rounded-full bg-[var(--th-surface-solid)]/90 flex items-center justify-center gap-1">
                            <span className="w-1 h-1 rounded-full bg-[var(--th-text)]/40" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--th-accent)]" />
                            <span className="w-1 h-1 rounded-full bg-[var(--th-text)]/40" />
                          </div>
                        </div>
                      )}
                      {skin.id === 'youtube' && (
                        <>
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <div className="w-8 h-5 rounded bg-[var(--th-accent)]/20 shrink-0" />
                            <div className="flex-1 space-y-1">
                              <div className="h-1 w-full rounded-full bg-[var(--th-text)]/45" />
                              <div className="h-1 w-2/3 rounded-full bg-[var(--th-border)]" />
                            </div>
                          </div>
                          <div className="space-y-1 -mx-1.5 -mb-1.5">
                            <div className="px-1.5 flex items-center justify-between">
                              <span className="w-4 h-2 rounded-full bg-[var(--th-cta-bg)]" />
                              <span className="flex gap-0.5">
                                <span className="w-2 h-1.5 rounded bg-[var(--th-border)]" />
                                <span className="w-2 h-1.5 rounded bg-[var(--th-border)]" />
                              </span>
                            </div>
                            <div className="h-1 w-full bg-[var(--th-border)]">
                              <div className="h-full w-3/4 bg-[var(--th-accent)]" />
                            </div>
                          </div>
                        </>
                      )}
                      {skin.id === 'vinyl' && (
                        <div className="h-full flex items-center gap-2 px-0.5">
                          <div className="w-8 h-8 rounded-full bg-neutral-900 border border-[var(--th-border)] flex items-center justify-center shrink-0">
                            <div className="w-3 h-3 rounded-full bg-[var(--th-accent)] border border-white/60" />
                          </div>
                          <div className="flex-1 space-y-1.5">
                            <div className="h-1 w-full rounded-full bg-[var(--th-text)]/45" />
                            <div className="h-1 w-full rounded-full bg-[var(--th-border)] overflow-hidden">
                              <div className="h-full w-1/2 bg-[var(--th-accent)]" />
                            </div>
                            <div className="w-4 h-2.5 rounded-md bg-[var(--th-cta-bg)]" />
                          </div>
                        </div>
                      )}
                      {skin.id === 'compact' && (
                        <>
                          <div className="h-1.5 w-full rounded-full bg-[var(--th-border)] overflow-hidden">
                            <div className="h-full w-2/3 bg-[var(--th-accent)]" />
                          </div>
                          <div className="grid grid-cols-3 gap-1 flex-1 pt-1">
                            <span className="rounded bg-[var(--th-border)]/70" />
                            <span className="rounded bg-[var(--th-cta-bg)]" />
                            <span className="rounded bg-[var(--th-border)]/70" />
                            <span className="rounded bg-[var(--th-accent-soft)]" />
                            <span className="rounded bg-[var(--th-border)]/70" />
                            <span className="rounded bg-[var(--th-border)]/70" />
                          </div>
                        </>
                      )}
                      {skin.id === 'cassette' && (
                        <div className="h-full rounded-md bg-gradient-to-br from-amber-950 via-stone-900 to-amber-900 p-1 flex flex-col justify-between">
                          <div className="rounded bg-amber-100/90 px-1 py-0.5 flex items-center justify-around">
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-stone-800 bg-stone-900/80" />
                            <span className="h-2 flex-1 mx-1 rounded-sm bg-stone-800/80" />
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-stone-800 bg-stone-900/80" />
                          </div>
                          <div className="flex items-center justify-center gap-1.5">
                            <span className="w-2.5 h-1.5 rounded-sm bg-amber-400/70" />
                            <span className="w-4 h-2 rounded-sm bg-amber-400" />
                            <span className="w-2.5 h-1.5 rounded-sm bg-amber-400/70" />
                          </div>
                        </div>
                      )}
                      {skin.id === 'cinema' && (
                        <div className="h-full rounded-md bg-black p-1 flex flex-col justify-between border border-amber-500/30">
                          <div className="flex-1 flex items-center justify-center">
                            <div className="w-5 h-5 rounded-full border border-amber-400/80 flex items-center justify-center shadow-[0_0_8px_rgba(251,191,36,0.45)]">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            </div>
                          </div>
                          <div className="h-[2px] w-full bg-white/15 overflow-hidden rounded-full">
                            <div className="h-full w-3/5 bg-amber-400" />
                          </div>
                        </div>
                      )}
                      {skin.id === 'wave' && (
                        <div className="h-full rounded-md bg-gradient-to-br from-slate-950 via-cyan-950 to-emerald-950 p-1 flex flex-col justify-between">
                          <div className="flex-1 flex items-end justify-center gap-[3px] pb-0.5">
                            <span className="w-1 h-2 rounded-full bg-cyan-400/70" />
                            <span className="w-1 h-4 rounded-full bg-cyan-300" />
                            <span className="w-1 h-3 rounded-full bg-emerald-400" />
                            <span className="w-1 h-5 rounded-full bg-cyan-200" />
                            <span className="w-1 h-3 rounded-full bg-emerald-300" />
                            <span className="w-1 h-4 rounded-full bg-cyan-400" />
                            <span className="w-1 h-2 rounded-full bg-emerald-500/70" />
                          </div>
                          <div className="h-[2px] w-full rounded-full bg-white/15 overflow-hidden">
                            <div className="h-full w-2/3 bg-gradient-to-r from-cyan-400 to-emerald-400" />
                          </div>
                        </div>
                      )}
                      {skin.id === 'polaroid' && (
                        <div className="h-full rounded-md bg-[var(--th-accent-soft)]/40 flex items-center justify-center p-0.5">
                          <div className="w-11 h-full rounded-sm bg-white border border-neutral-300 shadow-sm p-0.5 flex flex-col justify-between -rotate-2">
                            <div className="flex-1 rounded-[2px] bg-gradient-to-br from-rose-200 to-amber-100" />
                            <div className="h-1 w-2/3 rounded-full bg-neutral-400/70 mx-auto my-0.5" />
                          </div>
                        </div>
                      )}
                      {active && (
                        <span className="absolute top-1 end-1 w-3.5 h-3.5 rounded-full th-accent-bg flex items-center justify-center shadow-sm">
                          <Check className="w-2 h-2 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 leading-tight px-0.5">
                      <span className="block text-[12px] font-bold th-text truncate">
                        {skin.name}
                      </span>
                      <span className="block text-[10.5px] th-muted truncate mt-0.5">
                        {skin.hint}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Skip interval selector (5s / 10s / 15s / 30s) */}
          <div className="mt-4 pt-3.5 border-t th-border">
            <h4 className="text-[13.5px] font-bold th-text mb-0.5">
              {t.playerSkipIntervalLabel}
            </h4>
            <p className="text-[12px] th-muted mb-2.5">{t.playerSkipIntervalDesc}</p>
            <div className="grid grid-cols-4 gap-1.5" dir="ltr">
              {SKIP_INTERVAL_OPTIONS.map((sec) => {
                const active = prefs.skipSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSkipSeconds(sec)}
                    aria-pressed={active}
                    className={`min-h-[38px] rounded-xl text-[12.5px] font-bold font-mono-ltr tabular-nums transition-colors cursor-pointer border ${
                      active
                        ? 'th-accent-soft border-[var(--th-accent)] th-accent-text'
                        : 'th-pill border-transparent th-text'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Privacy & App Lock section */}
        {onOpenLockModal && (() => {
          void lockTick;
          const activeKind = getAppLockKind();
          const pinReady = hasAppPin();
          const patternReady = hasAppPattern();
          const lockIsActive = isAppLockActive();

          return (
            <div className="pb-4 mb-4 border-b th-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 th-accent-text shrink-0" />
                  <h3 className="text-[15px] font-bold th-text truncate">
                    {t.appLockTitle}
                  </h3>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    lockIsActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'th-pill th-muted'
                  }`}
                >
                  {lockIsActive
                    ? activeKind === 'pattern'
                      ? t.appLockPatternLabel
                      : t.appLockPasswordLabel
                    : t.appLockOffLabel}
                </span>
              </div>
              <p className="text-[12.5px] th-muted leading-snug">{t.appLockDesc}</p>

              {/* Full App Lock mode selector: Off / Password / Pattern (3x3) */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAppLockKind('none');
                    setLockTick((v) => v + 1);
                  }}
                  aria-pressed={activeKind === 'none'}
                  className={`min-h-[40px] px-2 rounded-xl text-[12px] font-semibold cursor-pointer transition-colors border ${
                    activeKind === 'none'
                      ? 'th-cta border-transparent'
                      : 'th-pill th-border'
                  }`}
                >
                  {t.appLockOffLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pinReady) {
                      setAppLockKind('password');
                      setLockTick((v) => v + 1);
                    } else {
                      onOpenLockModal('setup');
                    }
                  }}
                  aria-pressed={activeKind === 'password' && pinReady}
                  className={`min-h-[40px] px-2 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors border ${
                    activeKind === 'password' && pinReady
                      ? 'th-cta border-transparent'
                      : 'th-pill th-border'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.appLockPasswordLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (patternReady) {
                      setAppLockKind('pattern');
                      setLockTick((v) => v + 1);
                    } else {
                      onOpenLockModal('setup-pattern');
                    }
                  }}
                  aria-pressed={activeKind === 'pattern' && patternReady}
                  className={`min-h-[40px] px-2 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors border ${
                    activeKind === 'pattern' && patternReady
                      ? 'th-cta border-transparent'
                      : 'th-pill th-border'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.appLockPatternLabel}</span>
                </button>
              </div>

              {canUseNativeDeviceAuth() && (
                <div className="rounded-xl th-pill border th-border px-3 py-2 text-[12px] th-text flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 th-accent-text shrink-0" />
                  <span>{t.securityBiometricAvailable}</span>
                </div>
              )}

              {/* Password actions */}
              <div className="flex items-center gap-2">
                {pinReady ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenLockModal('change')}
                      className="flex-1 min-h-[38px] px-3 rounded-xl th-pill text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 th-accent-text shrink-0" />
                      <span>{t.changePinBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLockModal('remove')}
                      className="min-h-[38px] px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[12.5px] font-semibold cursor-pointer"
                    >
                      {t.removePinBtn}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenLockModal('setup')}
                    className="flex-1 min-h-[38px] px-3 rounded-xl th-pill text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 th-accent-text shrink-0" />
                    <span>{t.setPinBtn}</span>
                  </button>
                )}
              </div>

              {/* Pattern actions */}
              <div className="flex items-center gap-2">
                {patternReady ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenLockModal('change-pattern')}
                      className="flex-1 min-h-[38px] px-3 rounded-xl th-pill text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Grid3X3 className="w-3.5 h-3.5 th-accent-text shrink-0" />
                      <span>{t.patternChangeBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLockModal('remove-pattern')}
                      className="min-h-[38px] px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[12.5px] font-semibold cursor-pointer"
                    >
                      {t.patternRemoveBtn}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenLockModal('setup-pattern')}
                    className="flex-1 min-h-[38px] px-3 rounded-xl th-pill text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Grid3X3 className="w-3.5 h-3.5 th-accent-text shrink-0" />
                    <span>{t.patternSetBtn}</span>
                  </button>
                )}
              </div>

              {lockIsActive && (
                <div className="pt-2 space-y-2">
                  <div className="text-[12.5px] font-semibold th-text">
                    {t.appLockDelayLabel}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {AUTO_LOCK_DELAY_OPTIONS.map((sec) => {
                      const active = prefs.autoLockDelaySec === sec;
                      const label =
                        sec === 0
                          ? t.appLockDelayImmediate
                          : sec < 60
                            ? t.appLockDelaySeconds(sec)
                            : t.appLockDelayMinutes(sec / 60);
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setAutoLockDelaySec(sec)}
                          aria-pressed={active}
                          className={`min-h-[36px] px-1 rounded-xl text-[12px] font-semibold transition-colors cursor-pointer border ${
                            active
                              ? 'th-accent-soft border-[var(--th-accent)] th-accent-text'
                              : 'th-pill border-transparent th-text'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {lockIsActive && onLockAppNow && (
                <button
                  type="button"
                  onClick={onLockAppNow}
                  className="w-full min-h-[40px] px-3 rounded-xl th-cta text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>{t.appLockNowBtn}</span>
                </button>
              )}

              {/* Per-collection dedicated passwords */}
              {folders.length > 0 && (
                <div className="pt-3 border-t th-border space-y-2">
                  <div>
                    <h4 className="text-[13.5px] font-bold th-text">
                      {t.folderPasswordSectionTitle}
                    </h4>
                    <p className="text-[12px] th-muted">{t.folderPasswordSectionDesc}</p>
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1.5 pe-0.5">
                    {folders.map((folder) => {
                      const hasCustom = hasFolderCustomPassword(folder);
                      return (
                        <div
                          key={folder.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border th-border th-page"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="text-[15px] shrink-0">{folder.icon || '📁'}</span>
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-semibold th-text truncate">
                                {folder.name}
                              </div>
                              {(hasCustom || folder.locked) && (
                                <div className="text-[10.5px] th-accent-text font-semibold truncate">
                                  {hasCustom ? t.folderPasswordCustomBadge : t.lockedBadge}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenLockModal('setup-folder', folder)}
                              className="min-h-[30px] px-2.5 rounded-lg th-pill text-[11.5px] font-semibold cursor-pointer"
                            >
                              {hasCustom ? t.folderPasswordChangeBtn : t.folderPasswordSetBtn}
                            </button>
                            {(hasCustom || folder.locked) && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenLockModal(hasCustom ? 'remove-folder' : 'unlock', folder)
                                }
                                className="min-h-[30px] px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11.5px] font-semibold cursor-pointer"
                              >
                                {t.folderPasswordRemoveBtn}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Other Parameters section */}
        <div className="pb-4 mb-4 border-b th-border">
          <button
            type="button"
            onClick={() => setOtherParamsOpen((open) => !open)}
            aria-expanded={otherParamsOpen}
            className="w-full min-h-[48px] px-3 py-2.5 rounded-2xl th-pill flex items-center justify-between gap-3 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </span>
              <div className="min-w-0 text-start">
                <div className="text-[15px] font-bold th-text truncate">
                  {t.otherParamsTitle}
                </div>
                <div className="text-[12px] th-muted truncate">
                  {t.otherParamsDesc}
                </div>
              </div>
            </div>
            {otherParamsOpen ? (
              <ChevronUp className="w-4 h-4 th-muted shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 th-muted shrink-0" />
            )}
          </button>

          {otherParamsOpen && (
            <div className="mt-3 space-y-4 px-1">
              {/* View mode: List / Grid */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <LayoutGrid className="w-4 h-4 th-accent-text shrink-0" />
                  <span className="text-[14px] font-bold th-text">
                    {t.viewModeLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'list', label: t.viewListLabel, Icon: List },
                      { id: 'grid', label: t.viewGridLabel, Icon: LayoutGrid },
                    ] as Array<{ id: ViewModeOption; label: string; Icon: typeof List }>
                  ).map(({ id, label, Icon }) => {
                    const active = prefs.viewMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setViewMode(id)}
                        aria-pressed={active}
                        className={`min-h-[40px] px-3 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          active ? 'th-cta' : 'th-pill'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font display: size + weight + live preview */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 th-accent-text shrink-0" />
                  <h4 className="text-[14px] font-bold th-text">
                    {t.fontDisplayTitle}
                  </h4>
                </div>

                <div>
                  <div className="text-[12.5px] font-medium th-muted mb-1.5">
                    {t.fontSizeLabel}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'sm', label: t.fontSizeSm },
                        { id: 'md', label: t.fontSizeMd },
                        { id: 'lg', label: t.fontSizeLg },
                        { id: 'xl', label: t.fontSizeXl },
                      ] as Array<{ id: FontSizeOption; label: string }>
                    ).map((opt) => {
                      const active = prefs.fontSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFontSize(opt.id)}
                          aria-pressed={active}
                          className={`min-h-[38px] px-1.5 rounded-xl text-[12.5px] font-semibold transition-colors cursor-pointer ${
                            active ? 'th-cta' : 'th-pill'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[12.5px] font-medium th-muted mb-1.5">
                    {t.fontWeightLabel}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'normal', label: t.fontWeightNormal },
                        { id: 'bold', label: t.fontWeightBold },
                      ] as Array<{ id: FontWeightOption; label: string }>
                    ).map((opt) => {
                      const active = prefs.fontWeight === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFontWeight(opt.id)}
                          aria-pressed={active}
                          className={`min-h-[38px] px-3 rounded-xl text-[13px] transition-colors cursor-pointer ${
                            opt.id === 'bold' ? 'font-bold' : 'font-medium'
                          } ${active ? 'th-cta' : 'th-pill'}`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live mini preview box */}
                <div
                  className={`p-2.5 rounded-xl th-pill border th-border text-[14px] th-text leading-snug ${
                    prefs.textAlign === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {t.fontPreviewText}
                </div>
              </div>

              {/* Image alignment: left / right */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <ImageIcon className="w-4 h-4 th-accent-text shrink-0" />
                  <span className="text-[14px] font-bold th-text">
                    {t.imageAlignLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'right', label: t.alignRight, Icon: AlignRight },
                      { id: 'left', label: t.alignLeft, Icon: AlignLeft },
                    ] as Array<{ id: SideAlign; label: string; Icon: typeof AlignLeft }>
                  ).map(({ id, label, Icon }) => {
                    const active = prefs.imageAlign === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setImageAlign(id)}
                        aria-pressed={active}
                        className={`min-h-[40px] px-3 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          active ? 'th-cta' : 'th-pill'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Text alignment: right / left */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <AlignRight className="w-4 h-4 th-accent-text shrink-0" />
                  <span className="text-[14px] font-bold th-text">
                    {t.textAlignLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'right', label: t.alignRight, Icon: AlignRight },
                      { id: 'left', label: t.alignLeft, Icon: AlignLeft },
                    ] as Array<{ id: SideAlign; label: string; Icon: typeof AlignLeft }>
                  ).map(({ id, label, Icon }) => {
                    const active = prefs.textAlign === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTextAlign(id)}
                        aria-pressed={active}
                        className={`min-h-[40px] px-3 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          active ? 'th-cta' : 'th-pill'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Items per page (default 7) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <ListOrdered className="w-4 h-4 th-accent-text shrink-0" />
                    <span className="text-[14px] font-bold th-text truncate">
                      {t.pageSizeLabel}
                    </span>
                  </div>
                  <span className="text-[12.5px] font-semibold th-accent-text tabular-nums shrink-0">
                    {prefs.pageSize === 0 ? t.filterAll : <WesternDigits text={prefs.pageSize} />}
                    {prefs.pageSize === 7 ? ` · ${t.defaultBadge}` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PAGE_SIZE_OPTIONS.map((count) => {
                    const active = prefs.pageSize === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setPageSize(count)}
                        aria-pressed={active}
                        className={`min-h-[38px] rounded-xl text-[13.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                          active ? 'th-cta' : 'th-pill'
                        }`}
                      >
                        {count === 0 ? t.filterAll : <WesternDigits text={count} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Thumbnail size */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <ImageIcon className="w-4 h-4 th-accent-text shrink-0" />
                  <span className="text-[14px] font-bold th-text">
                    {t.thumbSizeLabel}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'sm', label: t.thumbSizeSm },
                      { id: 'md', label: t.thumbSizeMd },
                      { id: 'lg', label: t.thumbSizeLg },
                      { id: 'hidden', label: t.thumbSizeHidden },
                    ] as Array<{ id: ThumbSizeOption; label: string }>
                  ).map((opt) => {
                    const active = prefs.thumbSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setThumbSize(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[38px] px-1.5 rounded-xl text-[12.5px] font-semibold transition-colors cursor-pointer ${
                          active ? 'th-cta' : 'th-pill'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Details visibility (Date & Site name) */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <Eye className="w-4 h-4 th-accent-text shrink-0" />
                  <span className="text-[14px] font-bold th-text">
                    {t.detailsVisibilityLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowDate(!prefs.showDate)}
                    aria-pressed={prefs.showDate}
                    className={`min-h-[40px] px-3 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      prefs.showDate ? 'th-cta' : 'th-pill'
                    }`}
                  >
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span>{t.showDateLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDomain(!prefs.showDomain)}
                    aria-pressed={prefs.showDomain}
                    className={`min-h-[40px] px-3 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      prefs.showDomain ? 'th-cta' : 'th-pill'
                    }`}
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span>{t.showDomainLabel}</span>
                  </button>
                </div>
              </div>

              {/* Default sort order */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <ArrowUpDown className="w-4 h-4 th-accent-text shrink-0" />
                  <span className="text-[14px] font-bold th-text">
                    {t.defaultSortLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'newest', label: t.sortNewest },
                      { id: 'oldest', label: t.sortOldest },
                      { id: 'title', label: t.sortTitle },
                    ] as Array<{ id: SortOrder; label: string }>
                  ).map((opt) => {
                    const active = prefs.defaultSort === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDefaultSort(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[38px] px-2 rounded-xl text-[12.5px] font-semibold transition-colors cursor-pointer ${
                          active ? 'th-cta' : 'th-pill'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reset button */}
              <button
                type="button"
                onClick={resetPreferences}
                className="w-full min-h-[38px] px-3 rounded-xl th-pill text-[13px] font-medium th-muted inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.resetParamsBtn}</span>
              </button>
            </div>
          )}
        </div>

        {/* Storage summary & cleanup section */}
        <div className="pb-4 mb-4 border-b th-border">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2 min-w-0">
              <HardDrive className="w-4 h-4 th-accent-text shrink-0" />
              <h3 className="text-[15px] font-bold th-text truncate">
                {t.storageSectionTitle}
              </h3>
            </div>
            <span className="text-[11.5px] font-semibold th-muted tabular-nums shrink-0 font-mono-ltr">
              {t.statSizeLabel}: {storageStats.sizeText}
            </span>
          </div>
          <p className="text-[13px] th-muted mb-3">{t.storageSectionDesc}</p>

          <div className="grid grid-cols-4 gap-1.5 mb-3">
            <div className="rounded-xl th-pill px-2 py-2 text-center">
              <div className="text-[15px] font-bold th-text tabular-nums leading-tight">
                <WesternDigits text={folders.length} />
              </div>
              <div className="text-[10.5px] th-muted mt-0.5 truncate">
                {t.statCollections}
              </div>
            </div>
            <div className="rounded-xl th-pill px-2 py-2 text-center">
              <div className="text-[15px] font-bold th-text tabular-nums leading-tight">
                <WesternDigits text={links.length} />
              </div>
              <div className="text-[10.5px] th-muted mt-0.5 truncate">
                {t.statLinks}
              </div>
            </div>
            <div className="rounded-xl th-pill px-2 py-2 text-center">
              <div
                className={`text-[15px] font-bold tabular-nums leading-tight ${
                  storageStats.missingThumbsCount > 0 ? 'th-accent-text' : 'th-text'
                }`}
              >
                <WesternDigits text={storageStats.missingThumbsCount} />
              </div>
              <div className="text-[10.5px] th-muted mt-0.5 truncate">
                {t.statMissingThumbs}
              </div>
            </div>
            <div className="rounded-xl th-pill px-2 py-2 text-center">
              <div
                className={`text-[15px] font-bold tabular-nums leading-tight ${
                  storageStats.duplicateCount > 0 ? 'text-rose-600' : 'th-text'
                }`}
              >
                <WesternDigits text={storageStats.duplicateCount} />
              </div>
              <div className="text-[10.5px] th-muted mt-0.5 truncate">
                {t.statDuplicates}
              </div>
            </div>
          </div>

          {onOpenTrash && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrash();
              }}
              className="w-full min-h-[42px] px-3.5 py-2 mb-2 rounded-xl th-pill text-[13px] font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="truncate">{t.openTrashBtn}</span>
              </span>
              <span className="text-[12px] font-bold th-muted tabular-nums shrink-0">
                <WesternDigits text={trashCount} />
              </span>
            </button>
          )}

          {onOpenBrokenLinks && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBrokenLinks();
              }}
              className="w-full min-h-[42px] px-3.5 py-2 mb-2 rounded-xl th-pill text-[13px] font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Link2Off className="w-4 h-4 th-accent-text shrink-0" />
                <span className="truncate">{t.checkLinksBtn}</span>
              </span>
            </button>
          )}

          {storageStats.missingThumbsCount === 0 && storageStats.duplicateCount === 0 ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 text-[12.5px] font-medium flex items-center justify-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{t.noCleanupNeeded}</span>
            </div>
          ) : (
            <div className="space-y-2">
              {storageStats.missingThumbsCount > 0 && onFetchMissingPreviews && (
                <button
                  type="button"
                  disabled={isBusyCleanup}
                  onClick={() => void handleFetchMissing()}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl th-pill text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {fetchProgress ? (
                    <Loader2 className="w-4 h-4 animate-spin th-accent-text shrink-0" />
                  ) : (
                    <RefreshCw className="w-4 h-4 th-accent-text shrink-0" />
                  )}
                  <span>
                    {fetchProgress
                      ? t.fetchingProgress(fetchProgress.done, fetchProgress.total)
                      : t.fetchMissingThumbsBtn(storageStats.missingThumbsCount)}
                  </span>
                </button>
              )}

              {storageStats.duplicateCount > 0 && onRemoveDuplicates && (
                <button
                  type="button"
                  disabled={isBusyCleanup}
                  onClick={() => void handleRemoveDuplicates()}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {removingDupes ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Trash2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{t.removeDuplicatesBtn(storageStats.duplicateCount)}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Library statistics section */}
        <div className="p-3.5 rounded-2xl border th-border th-row space-y-3">
          <div className="flex items-start gap-2">
            <BarChart3 className="w-4 h-4 th-accent-text shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-[14px] font-bold th-text truncate">
                {t.libraryStatsTitle}
              </h3>
              <p className="text-[12px] th-muted leading-snug mt-0.5">
                {t.libraryStatsDesc}
              </p>
            </div>
          </div>

          {libraryStats.totalLinks === 0 ? (
            <p className="text-[12px] th-muted px-0.5">{t.libraryStatsEmpty}</p>
          ) : (
            <div className="space-y-3">
              {/* Watch progress */}
              <div className="p-2.5 rounded-xl border th-border th-page space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold th-text">{t.libraryStatsWatchProgress}</span>
                  <span className="th-muted font-semibold tabular-nums">
                    <WesternDigits
                      text={`${t.libraryStatsWatchedCount(libraryStats.watchedCount, libraryStats.totalLinks)} (${libraryStats.watchedPct}%)`}
                    />
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                    style={{ width: `${libraryStats.watchedPct}%` }}
                  />
                </div>
              </div>

              {/* By platform */}
              {libraryStats.platformRows.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-semibold th-muted px-0.5">
                    {t.libraryStatsByPlatform}
                  </div>
                  <div className="space-y-1.5">
                    {libraryStats.platformRows.map((row) => (
                      <div key={row.key} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="font-medium th-text truncate">{row.label}</span>
                          <span className="th-muted tabular-nums font-semibold shrink-0">
                            <WesternDigits text={`${row.count} (${row.pct}%)`} />
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.max(4, row.pct)}%`, backgroundColor: row.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Top collections */}
              {libraryStats.topCollections.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-semibold th-muted px-0.5">
                    {t.libraryStatsTopCollections}
                  </div>
                  <div className="space-y-1.5">
                    {libraryStats.topCollections.map((col) => (
                      <div key={col.id} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="font-medium th-text truncate">
                            {col.icon} {col.name}
                          </span>
                          <span className="th-muted tabular-nums font-semibold shrink-0">
                            <WesternDigits text={`${col.count}`} />
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.max(6, col.pct)}%`, backgroundColor: col.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Internal storage manager section */}
        <div className="p-3.5 rounded-2xl border th-border th-row space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 th-accent-text shrink-0" />
                <h3 className="text-[14px] font-bold th-text truncate">
                  {t.storageManagerTitle}
                </h3>
              </div>
              <p className="text-[12px] th-muted leading-snug mt-0.5">
                {t.storageManagerDesc}
              </p>
            </div>
            <button
              type="button"
              disabled={storageBusy}
              onClick={() => void refreshInternalStorage()}
              aria-label={t.storageManagerTitle}
              className="w-8 h-8 rounded-xl border th-border flex items-center justify-center th-muted hover:th-text cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${storageBusy ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border th-border th-page text-[12.5px] font-semibold th-text">
            <span className="truncate">
              <WesternDigits
                text={t.storageTotalUsedLabel(
                  formatBytes(internalStorage.totalBytes),
                  internalStorage.fileCount
                )}
              />
            </span>
          </div>

          {largestLocalLinks.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-[11.5px] font-semibold th-muted px-0.5">
                {t.storageLargestFilesLabel}
              </div>
              {largestLocalLinks.map(({ link, sizeBytes }) => (
                <div
                  key={link.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border th-border th-page"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {link.mediaType === 'audio' ? (
                      <Music className="w-4 h-4 th-accent-text shrink-0" />
                    ) : (
                      <Film className="w-4 h-4 th-accent-text shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold th-text truncate">
                        {link.title || link.mediaFileName || link.url}
                      </div>
                      {sizeBytes > 0 && (
                        <div className="text-[11px] th-muted">
                          <WesternDigits text={formatBytes(sizeBytes)} />
                        </div>
                      )}
                    </div>
                  </div>
                  {onDeleteLocalLink && (
                    <button
                      type="button"
                      disabled={storageBusy}
                      onClick={() => void handleDeleteLocalMediaLink(link)}
                      title={t.storageDeleteFileLabel}
                      aria-label={t.storageDeleteFileLabel}
                      className="w-8 h-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px] th-muted px-0.5">{t.storageEmptyLabel}</p>
          )}

          {storageNotice && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[12px] font-semibold">
              <WesternDigits text={storageNotice} />
            </div>
          )}

          {internalStorage.orphanKeys.length > 0 ? (
            <button
              type="button"
              disabled={storageBusy}
              onClick={() => void handleCleanOrphans()}
              className="w-full min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
            >
              {storageBusy ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Trash2 className="w-4 h-4 shrink-0" />
              )}
              <span>
                <WesternDigits text={t.storageCleanOrphansBtn(internalStorage.orphanKeys.length)} />
              </span>
            </button>
          ) : (
            <p className="text-[11.5px] th-muted px-0.5">{t.storageNoOrphansLabel}</p>
          )}
        </div>

        {/* Backup & import section */}
        <div>
          <h3 className="text-[15px] font-bold th-text mb-1">
            {t.backupSectionTitle}
          </h3>
          <p className="text-[13px] th-muted leading-relaxed mb-3">
            {t.backupDescription}
          </p>

          {(() => {
            const daysAgo = getDaysSinceBackup();
            const isOverdue = isBackupReminderDue(links.length);
            const dateStr = lastBackupAt
              ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : lang, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                }).format(new Date(lastBackupAt))
              : '';
            const ageStr =
              daysAgo === null
                ? ''
                : daysAgo === 0
                  ? t.lastBackupToday
                  : t.lastBackupDaysAgo(daysAgo);
            return (
              <div
                className={`mb-3 px-3 py-2.5 rounded-2xl border text-[12.5px] flex items-start gap-2 ${
                  isOverdue
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                    : 'th-border th-row th-muted'
                }`}
              >
                {isOverdue ? (
                  <Calendar className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                )}
                <div className="min-w-0 leading-snug">
                  <div className="font-semibold">
                    {lastBackupAt ? (
                      <WesternDigits text={t.lastBackupLabel(dateStr, ageStr)} />
                    ) : (
                      t.lastBackupNever
                    )}
                  </div>
                  {isOverdue && (
                    <div className="text-[11.5px] opacity-90 mt-0.5">
                      {t.backupReminderOverdue}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {hasNativeBackupDir && (
            <div className="mb-3 p-3 rounded-2xl border th-border th-row space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex items-start gap-2">
                  <FolderOpen className="w-4 h-4 th-accent-text shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold th-text">
                      {t.backupLocationLabel}
                    </div>
                    <div className="text-[12px] th-muted truncate mt-0.5" dir="auto">
                      {backupDir ? backupDir.name : t.backupLocationAskEveryTime}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleChooseBackupDir()}
                  className="min-h-[34px] px-3 rounded-full th-pill text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 th-accent-text shrink-0" />
                  <span>{backupDir ? t.backupChangeFolderBtn : t.backupChooseFolderBtn}</span>
                </button>
                {backupDir && (
                  <button
                    type="button"
                    onClick={handleClearBackupDir}
                    className="min-h-[34px] px-3 rounded-full th-pill text-[12px] font-semibold text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.backupResetFolderBtn}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExport(false)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-full th-cta disabled:opacity-60 text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{t.exportBackupBtn}</span>
            </button>

            {hasNativeBackupDir && backupDir && (
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport(true)}
                className="w-full min-h-[40px] px-4 py-2 rounded-full th-pill disabled:opacity-60 text-[13.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 th-accent-text" />
                <span>{t.backupSaveAsBtn}</span>
              </button>
            )}

            <label className="w-full min-h-[44px] px-4 py-2.5 rounded-full th-pill text-[14.5px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-4 h-4 th-accent-text" />
              <span>{importing ? t.importingLabel : t.importBackupBtn}</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                disabled={importing}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {status && (
          <div
            className={`mt-4 p-3 rounded-xl border text-[13px] leading-relaxed flex items-start gap-2 ${
              status.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {status.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{status.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
