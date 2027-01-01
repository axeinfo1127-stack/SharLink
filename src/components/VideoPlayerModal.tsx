import { useEffect, useMemo, useRef, useState, type ChangeEvent, type TouchEvent } from 'react';
import type Hls from 'hls.js';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Headphones,
  ListVideo,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  Moon,
  Music2,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Scaling,
  Send,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Subtitles,
  Sun,
  Trash2,
  Unlock,
  Upload,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  formatFileSize,
  getLocalMediaBlob,
  getLocalMediaIdFromUrl,
  isAndroidContentUri,
} from '../lib/db';
import { toWesternDigits, useI18n, WesternDigits } from '../lib/i18n';
import { downloadDirectMediaFile, sendUrlToExternalApp } from '../lib/mediaDownload';
import {
  AUDIO_FILTER_OPTIONS,
  DEFAULT_EQ_GAINS,
  EQ_BAND_FREQUENCIES,
  YOUTUBE_CAPTION_LANG_OPTIONS,
  usePreferences,
  type AudioFilterPreset,
  type EqBandGains,
  type YouTubeCaptionLang,
} from '../lib/preferences';
import {
  findActiveCueText,
  formatSubtitleOffsetLabel,
  parseSubtitleText,
  resolveYouTubeCaptionLang,
  type SubtitleCue,
} from '../lib/subtitles';
import {
  buildYouTubeEmbedUrl,
  detectVideoUrl,
  fetchResolvedVideoSources,
  tryOpenInOriginalApp,
  type ResolvedVideoStream,
} from '../lib/video';
import type { LinkItem, MediaTimestamp } from '../types';

interface VideoPlayerModalProps {
  link: LinkItem | null;
  queue?: LinkItem[];
  onSelectQueueItem?: (item: LinkItem) => void;
  onSaveProgress?: (
    linkId: string,
    progressSec: number,
    durationSec: number,
    watched?: boolean
  ) => void;
  onSaveTimestamps?: (linkId: string, timestamps: MediaTimestamp[]) => void;
  onClose: () => void;
}

interface QualityOption {
  id: string;
  label: string;
  levelIndex?: number;
  streamUrl?: string;
  ytQuality?: string;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const PLAY_LIMIT_PRESETS = [2, 3, 5, 10, 15, 20] as const;
const SLEEP_TIMER_PRESETS = [15, 30, 45, 60] as const;
const LONG_PRESS_LIMIT_MS = 2000;

const YOUTUBE_QUALITY_OPTIONS: QualityOption[] = [
  { id: 'auto', label: 'Auto', ytQuality: 'default' },
  { id: '1080p', label: '1080p HD', ytQuality: 'hd1080' },
  { id: '720p', label: '720p HD', ytQuality: 'hd720' },
  { id: '480p', label: '480p', ytQuality: 'large' },
  { id: '360p', label: '360p', ytQuality: 'medium' },
  { id: '240p', label: '240p', ytQuality: 'small' },
];

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoPlayerModal({
  link,
  queue = [],
  onSelectQueueItem,
  onSaveProgress,
  onSaveTimestamps,
  onClose,
}: VideoPlayerModalProps) {
  const { t, dir, lang } = useI18n();
  const { prefs, setAudioFilter, setCustomEqGains, setYoutubeCaptionLang } = usePreferences();
  const skin = prefs.playerSkin;
  const audioFilter = prefs.audioFilter;
  const customEqGains = prefs.customEqGains;
  const skipSeconds = prefs.skipSeconds;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLMediaElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement | null>(null);
  const ytTimeRef = useRef<number>(0);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const pendingResumeRef = useRef<{ time: number; shouldPlay: boolean } | null>(null);
  const prevQualityBeforeAudioRef = useRef<string>('auto');
  const bgServiceStartedRef = useRef<boolean>(false);
  const lastSavedSecRef = useRef<number>(-1);
  const appliedInitialResumeRef = useRef<string | null>(null);
  const wasMinimizedRef = useRef<boolean>(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);

  const localObjectUrlRef = useRef<string | null>(null);

  const info = useMemo(
    () =>
      link
        ? detectVideoUrl(link.url, {
            mediaType: link.mediaType,
            mediaMime: link.mediaMime,
            mediaFileName: link.mediaFileName,
          })
        : null,
    [link]
  );
  const isOfflineMedia = Boolean(info?.isOffline);
  const isLocalAudio = info?.kind === 'local-audio';
  const canOpenExternalLocal =
    Boolean(link && isAndroidContentUri(link.url)) &&
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.openInExternalPlayer === 'function';

  const [resolving, setResolving] = useState(false);
  const [resolvedStreams, setResolvedStreams] = useState<ResolvedVideoStream[]>([]);
  const [resolvedEmbedUrl, setResolvedEmbedUrl] = useState<string | undefined>(undefined);
  const [activeStreamUrl, setActiveStreamUrl] = useState<string>('');
  const [hlsLevels, setHlsLevels] = useState<QualityOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<string>('auto');

  const [audioOnly, setAudioOnly] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [subtitleMenuOpen, setSubtitleMenuOpen] = useState(false);
  const [externalCues, setExternalCues] = useState<SubtitleCue[]>([]);
  const [externalSubName, setExternalSubName] = useState('');
  const [externalSubError, setExternalSubError] = useState('');
  const [externalSubEnabled, setExternalSubEnabled] = useState(true);
  const [subtitleOffsetSec, setSubtitleOffsetSec] = useState(0);
  const [ytCurrentTime, setYtCurrentTime] = useState(0);
  const [queueOpen, setQueueOpen] = useState(false);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const repeatOne = repeatMode === 'one';
  const repeatAll = repeatMode === 'all';
  const cycleRepeatMode = () => {
    setStoppedByLimitNotice(false);
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  };
  const repeatAriaLabel =
    repeatMode === 'one'
      ? t.repeatOneLabel
      : repeatMode === 'all'
        ? t.repeatAllLabel
        : t.repeatOffLabel;
  const RepeatIcon = repeatMode === 'one' ? Repeat1 : Repeat;
  const [playLimitRemaining, setPlayLimitRemaining] = useState<number | null>(null);
  const [repeatLimitModalOpen, setRepeatLimitModalOpen] = useState(false);
  const [customLimitInput, setCustomLimitInput] = useState('');
  const [isHoldingAutoPlay, setIsHoldingAutoPlay] = useState(false);
  const [stoppedByLimitNotice, setStoppedByLimitNotice] = useState(false);
  const [resumedBannerSec, setResumedBannerSec] = useState<number | null>(null);
  const [shuffle, setShuffle] = useState(false);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepEndOfTrack, setSleepEndOfTrack] = useState(false);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [sleepExpiredNotice, setSleepExpiredNotice] = useState(false);
  const [timestampsOpen, setTimestampsOpen] = useState(false);
  const [timestampDraft, setTimestampDraft] = useState('');
  const [timestampsList, setTimestampsList] = useState<MediaTimestamp[]>([]);
  const [isNativePipActive, setIsNativePipActive] = useState(false);
  const [isLandscapeFullscreen, setIsLandscapeFullscreen] = useState(false);
  const [localRetryTick, setLocalRetryTick] = useState(0);
  const [disableOfflineCors, setDisableOfflineCors] = useState(false);
  const [mediaErrorCode, setMediaErrorCode] = useState<number | null>(null);
  const [brightness, setBrightness] = useState(1);
  const [gestureHud, setGestureHud] = useState<{
    kind: 'brightness' | 'volume';
    value: number;
  } | null>(null);
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    side: 'brightness' | 'volume';
    startValue: number;
    height: number;
    active: boolean;
  } | null>(null);
  const gestureHudTimerRef = useRef<number | null>(null);
  const suppressNextTapRef = useRef<boolean>(false);
  const [doubleTapHud, setDoubleTapHud] = useState<{
    side: 'left' | 'right';
    seconds: number;
    key: number;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const doubleTapHudTimerRef = useRef<number | null>(null);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [controlsLocked, setControlsLocked] = useState(false);
  const [unlockHintVisible, setUnlockHintVisible] = useState(false);
  const unlockHintTimerRef = useRef<number | null>(null);
  const [isHolding2x, setIsHolding2x] = useState(false);
  const hold2xTimerRef = useRef<number | null>(null);
  const savedRateBeforeHoldRef = useRef<number>(1);
  const [aspectMode, setAspectMode] = useState<'contain' | 'cover' | 'fill'>('contain');
  const [audioBoostPct, setAudioBoostPct] = useState<100 | 150 | 200>(100);
  const [filtersMenuOpen, setFiltersMenuOpen] = useState(false);
  const [playerToast, setPlayerToast] = useState<string>('');
  const playerToastTimerRef = useRef<number | null>(null);
  const [downloadState, setDownloadState] = useState<{ active: boolean; pct: number }>({
    active: false,
    pct: 0,
  });
  const duckedRef = useRef<boolean>(false);
  const audioNodesRef = useRef<{
    ctx: AudioContext;
    el: HTMLMediaElement;
    source: MediaElementAudioSourceNode;
    hp: BiquadFilterNode;
    mud: BiquadFilterNode;
    voice: BiquadFilterNode;
    lowShelf: BiquadFilterNode;
    highShelf: BiquadFilterNode;
    lp: BiquadFilterNode;
    eq: [BiquadFilterNode, BiquadFilterNode, BiquadFilterNode, BiquadFilterNode, BiquadFilterNode];
    comp: DynamicsCompressorNode;
    gain: GainNode;
  } | null>(null);

  const showPlayerToast = (message: string) => {
    setPlayerToast(message);
    if (playerToastTimerRef.current !== null) {
      window.clearTimeout(playerToastTimerRef.current);
    }
    playerToastTimerRef.current = window.setTimeout(() => {
      setPlayerToast('');
      playerToastTimerRef.current = null;
    }, 2400);
  };

  const queueIndex = useMemo(() => {
    if (!link || queue.length === 0) return -1;
    return queue.findIndex((item) => item.id === link.id);
  }, [link, queue]);

  const hasQueue = queue.length > 1 && queueIndex >= 0 && Boolean(onSelectQueueItem);
  const canGoPrev = hasQueue && queueIndex > 0;
  const canGoNext = hasQueue && queueIndex < queue.length - 1;

  const nativePipSupported =
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.canUseNativePip === 'function' &&
    Boolean(window.ShareLinkNative.canUseNativePip());

  const webPipSupported =
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    Boolean(document.pictureInPictureEnabled);

  // Listen to Android Activity PiP mode transitions
  useEffect(() => {
    const onPipChange = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean }>).detail;
      setIsNativePipActive(Boolean(detail?.active));
    };
    window.addEventListener('sharelink-pip-change', onPipChange);
    return () => {
      window.removeEventListener('sharelink-pip-change', onPipChange);
    };
  }, []);

  // Listen to phone rotation (native Android event + web matchMedia) for auto-landscape fullscreen
  useEffect(() => {
    const updateFromMedia = () => {
      try {
        const land = window.matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
        setIsLandscapeFullscreen(land);
      } catch {
        // Ignore matchMedia errors
      }
    };
    updateFromMedia();
    const onNativeOrient = (e: Event) => {
      const detail = (e as CustomEvent<{ landscape?: boolean }>).detail;
      setIsLandscapeFullscreen(Boolean(detail?.landscape));
    };
    window.addEventListener('sharelink-orientation-change', onNativeOrient);
    window.addEventListener('resize', updateFromMedia);
    window.addEventListener('orientationchange', updateFromMedia);
    return () => {
      window.removeEventListener('sharelink-orientation-change', onNativeOrient);
      window.removeEventListener('resize', updateFromMedia);
      window.removeEventListener('orientationchange', updateFromMedia);
    };
  }, []);

  // Enable free sensor rotation on Android while watching a video; restore when closed/audio-only
  useEffect(() => {
    const allowRotate = Boolean(link && !audioOnly && !isLocalAudio && !minimized);
    window.ShareLinkNative?.setVideoRotationMode?.(allowRotate);
    if (!allowRotate) {
      window.ShareLinkNative?.resetScreenBrightness?.();
      setBrightness(1);
    } else if (typeof window.ShareLinkNative?.getScreenBrightness === 'function') {
      try {
        const cur = window.ShareLinkNative.getScreenBrightness();
        if (Number.isFinite(cur) && cur >= 0.02 && cur <= 1) {
          setBrightness(cur);
        }
      } catch {
        // Ignore bridge read error
      }
    }
    return () => {
      window.ShareLinkNative?.setVideoRotationMode?.(false);
      window.ShareLinkNative?.resetScreenBrightness?.();
    };
  }, [link, audioOnly, isLocalAudio, minimized]);

  // Lock background scroll only when expanded modal is visible
  useEffect(() => {
    if (!link || minimized) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (repeatLimitModalOpen) {
          setRepeatLimitModalOpen(false);
        } else if (qualityMenuOpen || speedMenuOpen || subtitleMenuOpen) {
          setQualityMenuOpen(false);
          setSpeedMenuOpen(false);
          setSubtitleMenuOpen(false);
        } else if (audioOnly) {
          setMinimized(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [link, minimized, audioOnly, onClose, qualityMenuOpen, speedMenuOpen, subtitleMenuOpen, repeatLimitModalOpen]);

  // Listen for fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Listen to YouTube IFrame postMessage events to track currentTime for subtitle sync & resume
  useEffect(() => {
    if (!link || !info || info.kind !== 'youtube' || !resolvedEmbedUrl) return;
    const onMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      let data: unknown = event.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || typeof data !== 'object') return;
      const payload = data as {
        event?: string;
        info?: { currentTime?: unknown; duration?: unknown; playerState?: unknown };
      };
      if (payload.event === 'infoDelivery' && payload.info) {
        if (
          typeof payload.info.currentTime === 'number' &&
          Number.isFinite(payload.info.currentTime)
        ) {
          ytTimeRef.current = payload.info.currentTime;
          setYtCurrentTime(payload.info.currentTime);
        }
      }
    };
    window.addEventListener('message', onMessage);
    const sendListening = () => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(JSON.stringify({ event: 'listening' }), '*');
      } catch {
        // Non-fatal
      }
    };
    const t1 = window.setTimeout(sendListening, 800);
    const t2 = window.setTimeout(sendListening, 2200);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [link, info, resolvedEmbedUrl]);

  // Sleep timer countdown ticker
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepRemainingSec(null);
      return;
    }
    const tick = () => {
      const rem = Math.ceil((sleepEndAt - Date.now()) / 1000);
      if (rem <= 0) {
        setSleepEndAt(null);
        setSleepRemainingSec(null);
        setSleepEndOfTrack(false);
        const v = videoRef.current;
        if (v && !v.paused) {
          v.pause();
        }
        setIsPlaying(false);
        setSleepExpiredNotice(true);
        setControlsVisible(true);
        persistCurrentProgress(false);
        window.setTimeout(() => setSleepExpiredNotice(false), 5000);
      } else {
        setSleepRemainingSec(rem);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepEndAt]);

  // Resolve social / short video links and offline local media files
  useEffect(() => {
    if (!link || !info) return;
    let cancelled = false;

    if (localObjectUrlRef.current) {
      URL.revokeObjectURL(localObjectUrlRef.current);
      localObjectUrlRef.current = null;
    }

    setHasError(false);
    setMediaErrorCode(null);
    setDisableOfflineCors(false);
    setResolvedStreams([]);
    const initialEmbedUrl =
      info.kind === 'youtube' && info.videoId
        ? buildYouTubeEmbedUrl(info.videoId, {
            captionLang: resolveYouTubeCaptionLang(prefs.youtubeCaptionLang, lang),
            hl: lang,
          })
        : info.embedUrl;
    setResolvedEmbedUrl(initialEmbedUrl);
    setHlsLevels([]);
    setSelectedQuality('auto');
    setAudioOnly((prev) => (info.kind === 'local-audio' ? true : prev && wasMinimizedRef.current));
    setMinimized((prev) => (wasMinimizedRef.current ? prev : false));
    wasMinimizedRef.current = false;
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setIsPlaying(false);
    setQualityMenuOpen(false);
    setSpeedMenuOpen(false);
    setSubtitleMenuOpen(false);
    setExternalCues([]);
    setExternalSubName('');
    setExternalSubError('');
    setExternalSubEnabled(true);
    setSubtitleOffsetSec(0);
    setYtCurrentTime(0);
    ytTimeRef.current = 0;
    setQueueOpen(false);
    setSleepMenuOpen(false);
    setTimestampsOpen(false);
    setTimestampDraft('');
    setTimestampsList(
      Array.isArray(link.timestamps)
        ? [...link.timestamps].sort((a, b) => a.sec - b.sec)
        : []
    );
    setResumedBannerSec(null);
    setControlsVisible(true);
    setLoopA(null);
    setLoopB(null);
    setControlsLocked(false);
    setUnlockHintVisible(false);
    setIsHolding2x(false);
    pendingResumeRef.current = null;
    prevQualityBeforeAudioRef.current = 'auto';
    lastSavedSecRef.current = -1;
    appliedInitialResumeRef.current = null;

    if (info.kind === 'local-video' || info.kind === 'local-audio') {
      const localId = getLocalMediaIdFromUrl(link.url);
      if (localId) {
        setResolving(true);
        setActiveStreamUrl('');
        void getLocalMediaBlob(localId)
          .then((record) => {
            if (cancelled) return;
            if (!record || !record.blob) {
              setHasError(true);
              return;
            }
            const objUrl = URL.createObjectURL(record.blob);
            localObjectUrlRef.current = objUrl;
            setActiveStreamUrl(objUrl);
          })
          .catch(() => {
            if (!cancelled) setHasError(true);
          })
          .finally(() => {
            if (!cancelled) setResolving(false);
          });
        return () => {
          cancelled = true;
          if (localObjectUrlRef.current) {
            URL.revokeObjectURL(localObjectUrlRef.current);
            localObjectUrlRef.current = null;
          }
        };
      }

      if (
        isAndroidContentUri(link.url) &&
        (typeof window.ShareLinkNative?.getLocalMediaPlayUrlWithMeta === 'function' ||
          typeof window.ShareLinkNative?.getLocalMediaPlayUrl === 'function')
      ) {
        const playUrl =
          typeof window.ShareLinkNative?.getLocalMediaPlayUrlWithMeta === 'function'
            ? window.ShareLinkNative.getLocalMediaPlayUrlWithMeta(
                link.url,
                link.mediaFileName || link.title || '',
                link.mediaSize || 0
              )
            : window.ShareLinkNative.getLocalMediaPlayUrl!(link.url);
        if (playUrl) {
          setActiveStreamUrl(playUrl);
          setResolving(false);
          return;
        }
      }

      setHasError(true);
      setActiveStreamUrl('');
      setResolving(false);
      return;
    }

    if (info.kind === 'direct' || info.kind === 'hls' || info.kind === 'dash') {
      setActiveStreamUrl(link.url);
      setResolving(false);
      return;
    }

    setActiveStreamUrl('');

    if (info.needsServerResolve) {
      setResolving(true);
      void fetchResolvedVideoSources(link.url)
        .then((res) => {
          if (cancelled) return;
          if (res.streams.length > 0) {
            setResolvedStreams(res.streams);
            setActiveStreamUrl(res.streams[0].url);
            setSelectedQuality(res.streams[0].label);
          } else if (res.embedUrl) {
            setResolvedEmbedUrl(res.embedUrl);
          }
        })
        .finally(() => {
          if (!cancelled) setResolving(false);
        });
    } else {
      setResolving(false);
    }

    return () => {
      cancelled = true;
    };
  }, [link, info, localRetryTick]);

  const isNativePlayerMode = Boolean(activeStreamUrl);
  const isHlsUrl =
    isNativePlayerMode &&
    (info?.kind === 'hls' || activeStreamUrl.toLowerCase().includes('.m3u8'));

  // Keep Android auto-PiP eligibility synced with active video playback
  useEffect(() => {
    const eligible = Boolean(
      link && !audioOnly && !minimized && !isLocalAudio && (isPlaying || !isNativePlayerMode)
    );
    window.ShareLinkNative?.setPipVideoActive?.(eligible);
    return () => {
      window.ShareLinkNative?.setPipVideoActive?.(false);
    };
  }, [link, audioOnly, minimized, isLocalAudio, isPlaying, isNativePlayerMode]);

  // Attach HLS.js or direct HTML5 source
  useEffect(() => {
    const video = videoRef.current;
    if (!link || !video || !isNativePlayerMode || !activeStreamUrl) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setHasError(false);
    setIsBuffering(true);
    setHlsLevels([]);

    const resumeAfterReady = () => {
      const pending = pendingResumeRef.current;
      if (pending) {
        pendingResumeRef.current = null;
        try {
          if (Number.isFinite(pending.time) && pending.time > 0) {
            video.currentTime = pending.time;
          }
        } catch {
          // Ignore seek errors before metadata
        }
        if (pending.shouldPlay) {
          void video.play().catch(() => {});
        }
      } else {
        const savedSec = link.watchProgressSec || 0;
        const vidDur = video.duration || link.watchDurationSec || 0;
        const shouldResume =
          appliedInitialResumeRef.current !== link.id &&
          !link.watched &&
          savedSec >= 5 &&
          (vidDur === 0 || savedSec < vidDur * 0.9);
        if (shouldResume) {
          appliedInitialResumeRef.current = link.id;
          try {
            video.currentTime = savedSec;
            setCurrentTime(savedSec);
            setResumedBannerSec(savedSec);
            window.setTimeout(() => setResumedBannerSec(null), 6500);
          } catch {
            // Ignore seek failure
          }
        }
        void video.play().catch(() => {
          // Autoplay may be blocked by browser policy
        });
      }
    };

    let cancelled = false;
    let localHls: Hls | null = null;

    if (isHlsUrl) {
      void import('hls.js').then(({ default: HlsLib }) => {
        if (cancelled) return;
        if (HlsLib.isSupported()) {
          const hls = new HlsLib({
            enableWorker: true,
            lowLatencyMode: false,
          });
          localHls = hls;
          hlsRef.current = hls;
          hls.loadSource(activeStreamUrl);
          hls.attachMedia(video);

          hls.on(HlsLib.Events.MANIFEST_PARSED, (_event, data) => {
            const seenHeights = new Set<number>();
            const levelOpts: QualityOption[] = data.levels
              .map((lvl, index) => ({ lvl, index }))
              .filter(({ lvl }) => {
                const h = lvl.height || 0;
                if (h > 0 && seenHeights.has(h)) return false;
                if (h > 0) seenHeights.add(h);
                return true;
              })
              .sort(
                (a, b) =>
                  (b.lvl.height || b.lvl.bitrate || 0) - (a.lvl.height || a.lvl.bitrate || 0)
              )
              .map(({ lvl, index }) => ({
                id: `hls-${index}`,
                label: lvl.height
                  ? `${lvl.height}p`
                  : `${Math.round((lvl.bitrate || 0) / 1000)} kbps`,
                levelIndex: index,
              }));
            setHlsLevels(levelOpts);
            setSelectedQuality('auto');
            setIsBuffering(false);
            resumeAfterReady();
          });

          hls.on(HlsLib.Events.ERROR, (_event, data) => {
            if (data.fatal) {
              if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR) {
                hls.startLoad();
              } else if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR) {
                hls.recoverMediaError();
              } else {
                hls.destroy();
                hlsRef.current = null;
                setIsBuffering(false);
                setHasError(true);
              }
            }
          });
        } else {
          video.src = activeStreamUrl;
          video.load();
          video.addEventListener(
            'loadedmetadata',
            () => {
              setIsBuffering(false);
              resumeAfterReady();
            },
            { once: true }
          );
        }
      });

      return () => {
        cancelled = true;
        if (localHls) {
          localHls.destroy();
          localHls = null;
        }
        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
      };
    }

    video.src = activeStreamUrl;
    video.load();
    let readyFired = false;
    const onReady = () => {
      if (readyFired || cancelled) return;
      readyFired = true;
      setIsBuffering(false);
      resumeAfterReady();
    };
    video.addEventListener('loadedmetadata', onReady);
    video.addEventListener('canplay', onReady);

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', onReady);
      video.removeEventListener('canplay', onReady);
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [link, activeStreamUrl, isNativePlayerMode, isHlsUrl, localRetryTick, disableOfflineCors]);

  // Apply playbackRate & mute/volume
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = playbackRate;
  }, [playbackRate, isNativePlayerMode]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
    video.volume = volume;
  }, [isMuted, volume, isNativePlayerMode]);

  // Media Session API + Android Foreground Audio Service for lock-screen playback
  useEffect(() => {
    if (!link || !info) return;
    const nativeBridge = window.ShareLinkNative;
    const shouldRunBgService = isNativePlayerMode && (audioOnly || isPlaying);

    if ('mediaSession' in navigator && isNativePlayerMode) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: link.title,
          artist: info.platformLabel,
          album: 'shareLink',
          artwork: link.img ? [{ src: link.img, sizes: '512x512', type: 'image/jpeg' }] : [],
        });
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

        navigator.mediaSession.setActionHandler('play', () => {
          void videoRef.current?.play().catch(() => {});
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          videoRef.current?.pause();
        });
        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          const v = videoRef.current;
          if (!v) return;
          v.currentTime = Math.max(0, v.currentTime - (details.seekOffset || skipSeconds));
        });
        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          const v = videoRef.current;
          if (!v) return;
          v.currentTime = Math.min(
            v.duration || 0,
            v.currentTime + (details.seekOffset || skipSeconds)
          );
        });
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          const v = videoRef.current;
          if (v && typeof details.seekTime === 'number') {
            v.currentTime = details.seekTime;
          }
        });
        navigator.mediaSession.setActionHandler(
          'previoustrack',
          canGoPrev && onSelectQueueItem
            ? () => {
                persistCurrentProgress(false);
                wasMinimizedRef.current = minimized;
                onSelectQueueItem(queue[queueIndex - 1]);
              }
            : null
        );
        navigator.mediaSession.setActionHandler(
          'nexttrack',
          canGoNext && onSelectQueueItem
            ? () => {
                persistCurrentProgress(false);
                wasMinimizedRef.current = minimized;
                onSelectQueueItem(queue[queueIndex + 1]);
              }
            : null
        );
        navigator.mediaSession.setActionHandler('stop', () => {
          persistCurrentProgress(false);
          videoRef.current?.pause();
          onClose();
        });
      } catch {
        // MediaSession partially supported
      }
    }

    if (shouldRunBgService) {
      if (!bgServiceStartedRef.current) {
        bgServiceStartedRef.current = true;
        nativeBridge?.startBackgroundAudio?.(link.title, info.platformLabel, isPlaying);
      } else {
        nativeBridge?.updateBackgroundAudio?.(link.title, info.platformLabel, isPlaying);
      }
    }
  }, [link, info, isNativePlayerMode, audioOnly, isPlaying, onClose, canGoPrev, canGoNext, queue, queueIndex, onSelectQueueItem, minimized, skipSeconds]);

  // Listen for Android notification media controls (Play / Pause / Prev / Next / Stop)
  useEffect(() => {
    if (!link) return;
    const onNativeMediaAction = (event: Event) => {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action;
      const v = videoRef.current;
      if (action === 'play') {
        void v?.play().catch(() => {});
      } else if (action === 'pause') {
        v?.pause();
      } else if (action === 'prev' && canGoPrev && onSelectQueueItem) {
        persistCurrentProgress(false);
        wasMinimizedRef.current = minimized;
        onSelectQueueItem(queue[queueIndex - 1]);
      } else if (action === 'next' && canGoNext && onSelectQueueItem) {
        persistCurrentProgress(false);
        wasMinimizedRef.current = minimized;
        onSelectQueueItem(queue[queueIndex + 1]);
      } else if (action === 'duck') {
        duckedRef.current = true;
        if (audioNodesRef.current) {
          const baseGain = audioBoostPct === 200 ? 2.55 : audioBoostPct === 150 ? 1.75 : 1;
          audioNodesRef.current.gain.gain.setTargetAtTime(
            baseGain * 0.25,
            audioNodesRef.current.ctx.currentTime,
            0.05
          );
        } else if (v) {
          v.volume = 0.25;
        }
      } else if (action === 'unduck') {
        duckedRef.current = false;
        if (audioNodesRef.current) {
          const baseGain = audioBoostPct === 200 ? 2.55 : audioBoostPct === 150 ? 1.75 : 1;
          audioNodesRef.current.gain.gain.setTargetAtTime(
            baseGain,
            audioNodesRef.current.ctx.currentTime,
            0.08
          );
        } else if (v) {
          v.volume = volume;
        }
      } else if (action === 'stop') {
        duckedRef.current = false;
        persistCurrentProgress(false);
        v?.pause();
        onClose();
      }
    };
    window.addEventListener('sharelink-media-action', onNativeMediaAction);
    return () => window.removeEventListener('sharelink-media-action', onNativeMediaAction);
  }, [
    link,
    onClose,
    canGoPrev,
    canGoNext,
    queue,
    queueIndex,
    onSelectQueueItem,
    minimized,
    audioBoostPct,
    volume,
  ]);

  // Stop foreground service and clear MediaSession on close/unmount
  useEffect(() => {
    if (link) return;
    if (bgServiceStartedRef.current) {
      bgServiceStartedRef.current = false;
      window.ShareLinkNative?.stopBackgroundAudio?.();
    }
    if (audioNodesRef.current) {
      void audioNodesRef.current.ctx.close().catch(() => {});
      audioNodesRef.current = null;
    }
    if (playerToastTimerRef.current !== null) {
      window.clearTimeout(playerToastTimerRef.current);
      playerToastTimerRef.current = null;
    }
    setFiltersMenuOpen(false);
    setPlayerToast('');
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none';
      } catch {
        // Ignore
      }
    }
  }, [link]);

  useEffect(() => {
    return () => {
      if (bgServiceStartedRef.current) {
        bgServiceStartedRef.current = false;
        window.ShareLinkNative?.stopBackgroundAudio?.();
      }
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      if (gestureHudTimerRef.current !== null) {
        window.clearTimeout(gestureHudTimerRef.current);
        gestureHudTimerRef.current = null;
      }
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (doubleTapHudTimerRef.current !== null) {
        window.clearTimeout(doubleTapHudTimerRef.current);
        doubleTapHudTimerRef.current = null;
      }
    };
  }, []);

  // Auto-hide controls while playing video
  const scheduleHideControls = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (
      isPlaying &&
      !qualityMenuOpen &&
      !speedMenuOpen &&
      !subtitleMenuOpen &&
      !repeatLimitModalOpen &&
      !audioOnly
    ) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3200);
    }
  };

  useEffect(() => {
    if (!isNativePlayerMode || audioOnly) {
      setControlsVisible(true);
      return;
    }
    scheduleHideControls();
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [
    isPlaying,
    qualityMenuOpen,
    speedMenuOpen,
    subtitleMenuOpen,
    repeatLimitModalOpen,
    isNativePlayerMode,
    audioOnly,
  ]);

  if (!link || !info) return null;

  const qualityOptions: QualityOption[] = (() => {
    if (hlsLevels.length > 0) {
      return [{ id: 'auto', label: t.videoQualityAuto, levelIndex: -1 }, ...hlsLevels];
    }
    if (resolvedStreams.length > 1) {
      return resolvedStreams.map((s) => ({
        id: s.label,
        label: s.label === 'HD' ? t.videoDirectHd : s.label === 'SD' ? t.videoDirectSd : s.label,
        streamUrl: s.url,
      }));
    }
    if (!isNativePlayerMode && info.kind === 'youtube') {
      return YOUTUBE_QUALITY_OPTIONS.map((opt) =>
        opt.id === 'auto' ? { ...opt, label: t.videoQualityAuto } : opt
      );
    }
    return [];
  })();

  const activeQualityLabel =
    qualityOptions.find((q) => q.id === selectedQuality)?.label || t.videoQualityAuto;

  const handleSelectQuality = (opt: QualityOption) => {
    setSelectedQuality(opt.id);
    setQualityMenuOpen(false);

    if (typeof opt.levelIndex === 'number' && hlsRef.current) {
      hlsRef.current.currentLevel = opt.levelIndex;
      return;
    }

    if (opt.streamUrl && opt.streamUrl !== activeStreamUrl) {
      const video = videoRef.current;
      pendingResumeRef.current = {
        time: video ? video.currentTime : currentTime,
        shouldPlay: video ? !video.paused : true,
      };
      setActiveStreamUrl(opt.streamUrl);
      return;
    }

    if (opt.ytQuality && iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: 'setPlaybackQualityRange',
            args: [opt.ytQuality, opt.ytQuality],
          }),
          '*'
        );
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: 'setPlaybackQuality',
            args: [opt.ytQuality],
          }),
          '*'
        );
      } catch {
        // Non-fatal
      }
    }
  };

  const getCaptionLangLabel = (code: YouTubeCaptionLang): string => {
    switch (code) {
      case 'off':
        return t.subtitlesOff;
      case 'app':
        return t.subtitlesFollowApp;
      case 'ar':
        return t.subtitlesLangArabic;
      case 'en':
        return t.subtitlesLangEnglish;
      case 'fr':
        return t.subtitlesLangFrench;
      case 'es':
        return t.subtitlesLangSpanish;
      case 'de':
        return t.subtitlesLangGerman;
    }
  };

  const handleSelectYoutubeCaptionLang = (code: YouTubeCaptionLang) => {
    setYoutubeCaptionLang(code);
    setSubtitleMenuOpen(false);
    if (info.kind !== 'youtube' || !info.videoId) return;

    const resolvedLang = resolveYouTubeCaptionLang(code, lang);
    // Try instant JS API toggle first
    if (iframeRef.current?.contentWindow) {
      try {
        if (resolvedLang) {
          iframeRef.current.contentWindow.postMessage(
            JSON.stringify({ event: 'command', func: 'loadModule', args: ['captions'] }),
            '*'
          );
          iframeRef.current.contentWindow.postMessage(
            JSON.stringify({
              event: 'command',
              func: 'setOption',
              args: ['captions', 'track', { languageCode: resolvedLang }],
            }),
            '*'
          );
        } else {
          iframeRef.current.contentWindow.postMessage(
            JSON.stringify({ event: 'command', func: 'unloadModule', args: ['captions'] }),
            '*'
          );
        }
      } catch {
        // Non-fatal
      }
    }

    // Rebuild embed URL so cc_load_policy / cc_lang_pref / hl definitely apply
    const startSec = ytTimeRef.current > 2 ? Math.floor(ytTimeRef.current) : undefined;
    setResolvedEmbedUrl(
      buildYouTubeEmbedUrl(info.videoId, {
        captionLang: resolvedLang,
        hl: lang,
        startSec,
      })
    );
  };

  const handleSubtitleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSubtitleText(text);
      if (parsed.length === 0) {
        setExternalSubError(t.subtitlesInvalidFile);
        return;
      }
      setExternalCues(parsed);
      setExternalSubName(file.name);
      setExternalSubError('');
      setExternalSubEnabled(true);
      setSubtitleOffsetSec(0);
    } catch {
      setExternalSubError(t.subtitlesInvalidFile);
    }
  };

  const handleClearExternalSubtitle = () => {
    setExternalCues([]);
    setExternalSubName('');
    setExternalSubError('');
    setExternalSubEnabled(true);
    setSubtitleOffsetSec(0);
  };

  const activeSubtitleText =
    externalSubEnabled && externalCues.length > 0
      ? findActiveCueText(
          externalCues,
          (isNativePlayerMode ? currentTime : ytCurrentTime) + subtitleOffsetSec
        )
      : '';

  const isSubtitleActive =
    (externalSubEnabled && externalCues.length > 0) ||
    (!isNativePlayerMode && info.kind === 'youtube' && prefs.youtubeCaptionLang !== 'off');

  const renderSubtitleMenu = (placement: 'top' | 'bottom') => {
    const isYt = !isNativePlayerMode && info.kind === 'youtube';
    return (
      <div className="relative shrink-0" data-player-menu>
        <button
          type="button"
          onClick={() => {
            setSubtitleMenuOpen((v) => !v);
            setQualityMenuOpen(false);
            setSpeedMenuOpen(false);
          }}
          aria-label={t.subtitlesLabel}
          title={t.subtitlesLabel}
          className={`h-10 px-2.5 rounded-full backdrop-blur-sm text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
            placement === 'bottom'
              ? isSubtitleActive
                ? 'th-accent-soft'
                : 'hover:bg-white/15'
              : isSubtitleActive
                ? 'bg-[var(--th-accent)] text-white shadow-sm'
                : 'bg-black/45 hover:bg-white/20 text-white'
          }`}
        >
          <Subtitles className="w-4 h-4" />
          <span className="hidden sm:inline">CC</span>
        </button>
        {subtitleMenuOpen && (
          <div
            className={`absolute end-0 ${
              placement === 'bottom' ? 'bottom-12' : 'mt-2'
            } w-64 max-w-[85vw] rounded-2xl th-sheet shadow-2xl p-2 z-40 space-y-2.5 text-start`}
          >
            {isYt && (
              <div className="space-y-1.5">
                <div className="px-1.5 text-[11px] font-semibold th-muted">
                  {t.subtitlesLabel}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {YOUTUBE_CAPTION_LANG_OPTIONS.map((code) => {
                    const active = prefs.youtubeCaptionLang === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleSelectYoutubeCaptionLang(code)}
                        className={`min-h-[34px] px-2 rounded-xl text-[12px] font-medium flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                          active ? 'th-accent-soft' : 'th-sheet-item'
                        }`}
                      >
                        <span className="truncate">{getCaptionLangLabel(code)}</span>
                        {active && <Check className="w-3.5 h-3.5 th-accent-text shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                <p className="px-1.5 text-[10.5px] th-muted leading-snug">
                  {t.subtitlesReloadingNote}
                </p>
              </div>
            )}

            <div className={`${isYt ? 'pt-2 border-t border-[var(--th-border)]' : ''} space-y-2`}>
              <button
                type="button"
                onClick={() => subtitleInputRef.current?.click()}
                className="w-full min-h-[38px] px-3 rounded-xl th-pill hover:opacity-90 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.subtitlesLoadFile}</span>
              </button>

              {externalSubError && (
                <p className="px-1.5 text-[11px] text-rose-400 leading-snug">
                  {externalSubError}
                </p>
              )}

              {externalCues.length > 0 && (
                <div className="rounded-xl bg-black/15 border border-[var(--th-border)] p-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExternalSubEnabled((v) => !v)}
                      className={`text-[11.5px] font-semibold truncate text-start cursor-pointer ${
                        externalSubEnabled ? 'th-accent-text' : 'th-muted line-through'
                      }`}
                    >
                      {t.subtitlesExternalActive(externalSubName, externalCues.length)}
                    </button>
                    <button
                      type="button"
                      onClick={handleClearExternalSubtitle}
                      aria-label={t.subtitlesClearFile}
                      title={t.subtitlesClearFile}
                      className="w-7 h-7 rounded-lg hover:bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] th-muted">{t.subtitlesOffsetLabel}</span>
                    <div className="flex items-center gap-1" dir="ltr">
                      <button
                        type="button"
                        onClick={() => setSubtitleOffsetSec((v) => Math.round((v - 0.5) * 10) / 10)}
                        className="w-7 h-7 rounded-lg th-pill text-[11px] font-bold cursor-pointer"
                      >
                        -
                      </button>
                      <span className="min-w-[40px] text-center text-[11px] font-mono-ltr tabular-nums font-bold">
                        {formatSubtitleOffsetLabel(subtitleOffsetSec)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubtitleOffsetSec((v) => Math.round((v + 0.5) * 10) / 10)}
                        className="w-7 h-7 rounded-lg th-pill text-[11px] font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const handleToggleAudioOnly = () => {
    const next = !audioOnly;
    setAudioOnly(next);
    setQualityMenuOpen(false);
    setSpeedMenuOpen(false);
    setSubtitleMenuOpen(false);
    setControlsVisible(true);

    // On HLS streams, save mobile data by dropping to lowest resolution when audio-only
    if (hlsRef.current && hlsLevels.length > 0) {
      if (next) {
        prevQualityBeforeAudioRef.current = selectedQuality;
        const lowest = hlsLevels[hlsLevels.length - 1];
        if (typeof lowest.levelIndex === 'number') {
          hlsRef.current.currentLevel = lowest.levelIndex;
          setSelectedQuality(lowest.id);
        }
      } else {
        const restoreId = prevQualityBeforeAudioRef.current;
        const restoreOpt =
          qualityOptions.find((q) => q.id === restoreId) || qualityOptions[0];
        if (restoreOpt && typeof restoreOpt.levelIndex === 'number') {
          hlsRef.current.currentLevel = restoreOpt.levelIndex;
          setSelectedQuality(restoreOpt.id);
        }
      }
    }
  };

  function persistCurrentProgress(forceWatched?: boolean) {
    if (!link || !onSaveProgress) return;
    const v = videoRef.current;
    const dur = Number.isFinite(v?.duration) && (v?.duration || 0) > 0 ? v!.duration : duration;
    const pos = Number.isFinite(v?.currentTime) ? v!.currentTime : currentTime;
    if (dur <= 0 && pos <= 0) return;
    const isComplete = Boolean(forceWatched) || (dur > 0 && pos >= dur * 0.9);
    onSaveProgress(link.id, isComplete ? dur : pos, dur, isComplete ? true : undefined);
    lastSavedSecRef.current = Math.floor(pos);
  }

  const clearAutoPlayHoldTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setIsHoldingAutoPlay(false);
  };

  const handleAutoPlayPointerDown = () => {
    clearAutoPlayHoldTimer();
    longPressTriggeredRef.current = false;
    setIsHoldingAutoPlay(true);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressTriggeredRef.current = true;
      setIsHoldingAutoPlay(false);
      try {
        navigator.vibrate?.(35);
      } catch {
        // Vibration unavailable
      }
      setCustomLimitInput(playLimitRemaining !== null ? String(playLimitRemaining) : '');
      setQualityMenuOpen(false);
      setSpeedMenuOpen(false);
      setRepeatLimitModalOpen(true);
    }, LONG_PRESS_LIMIT_MS);
  };

  const handleAutoPlayClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    setStoppedByLimitNotice(false);
    setAutoPlayNext((prev) => {
      const next = !prev;
      if (!next) {
        setPlayLimitRemaining(null);
      }
      return next;
    });
  };

  const applyPlayLimit = (count: number | null) => {
    setStoppedByLimitNotice(false);
    setRepeatLimitModalOpen(false);
    if (count === null || count <= 0) {
      setPlayLimitRemaining(null);
      return;
    }
    const clamped = Math.max(1, Math.min(999, Math.floor(count)));
    setPlayLimitRemaining(clamped);
    setAutoPlayNext(true);
    // If there is no queue (single video/audio), enable repeatOne so it plays that many times and stops
    if (!hasQueue) {
      setRepeatMode('one');
    }
  };

  const handleMediaEnded = () => {
    setIsPlaying(false);
    persistCurrentProgress(true);

    if (sleepEndOfTrack) {
      setSleepEndOfTrack(false);
      setSleepEndAt(null);
      setSleepRemainingSec(null);
      setSleepExpiredNotice(true);
      setControlsVisible(true);
      window.setTimeout(() => setSleepExpiredNotice(false), 5000);
      return;
    }

    if (playLimitRemaining !== null) {
      const nextRemaining = playLimitRemaining - 1;
      if (nextRemaining <= 0) {
        setPlayLimitRemaining(null);
        setStoppedByLimitNotice(true);
        setControlsVisible(true);
        return;
      }
      setPlayLimitRemaining(nextRemaining);
    }

    if (repeatOne) {
      const v = videoRef.current;
      if (v) {
        v.currentTime = 0;
        setCurrentTime(0);
        void v.play().catch(() => {});
      }
      return;
    }

    if (autoPlayNext && hasQueue && onSelectQueueItem) {
      if (shuffle) {
        const candidates = queue.filter((item) => item.id !== link?.id);
        if (candidates.length > 0) {
          const picked = candidates[Math.floor(Math.random() * candidates.length)];
          wasMinimizedRef.current = minimized;
          onSelectQueueItem(picked);
          return;
        }
      }
      if (canGoNext) {
        wasMinimizedRef.current = minimized;
        onSelectQueueItem(queue[queueIndex + 1]);
      } else if (repeatAll && queue.length > 0) {
        wasMinimizedRef.current = minimized;
        onSelectQueueItem(queue[0]);
      }
    }
  };

  const handleAddTimestamp = () => {
    if (!link || !onSaveTimestamps) return;
    const sec = Math.max(0, Math.floor(videoRef.current?.currentTime ?? currentTime));
    const label = timestampDraft.trim() || formatTime(sec);
    const nextEntry: MediaTimestamp = {
      id: `ts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sec,
      label,
      createdAt: Date.now(),
    };
    const updated = [...timestampsList, nextEntry].sort((a, b) => a.sec - b.sec);
    setTimestampsList(updated);
    setTimestampDraft('');
    onSaveTimestamps(link.id, updated);
  };

  const handleDeleteTimestamp = (id: string) => {
    if (!link || !onSaveTimestamps) return;
    const updated = timestampsList.filter((item) => item.id !== id);
    setTimestampsList(updated);
    onSaveTimestamps(link.id, updated);
  };

  const handleJumpToTimestamp = (sec: number) => {
    const v = videoRef.current;
    if (v) {
      v.currentTime = sec;
      setCurrentTime(sec);
      void v.play().catch(() => {});
    }
    setTimestampsOpen(false);
    setControlsVisible(true);
  };

  const goToQueueItem = (target: LinkItem, keepMinimized = false) => {
    if (!onSelectQueueItem) return;
    persistCurrentProgress(false);
    setStoppedByLimitNotice(false);
    wasMinimizedRef.current = keepMinimized || minimized;
    setQueueOpen(false);
    onSelectQueueItem(target);
  };

  const handleClose = () => {
    persistCurrentProgress(false);
    clearAutoPlayHoldTimer();
    if (bgServiceStartedRef.current) {
      bgServiceStartedRef.current = false;
      window.ShareLinkNative?.stopBackgroundAudio?.();
    }
    wasMinimizedRef.current = false;
    setMinimized(false);
    setQueueOpen(false);
    setRepeatMode('off');
    setPlayLimitRemaining(null);
    setRepeatLimitModalOpen(false);
    setStoppedByLimitNotice(false);
    setGestureHud(null);
    window.ShareLinkNative?.resetScreenBrightness?.();
    onClose();
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    setStoppedByLimitNotice(false);
    if (video.paused || video.ended) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
    setControlsVisible(true);
    scheduleHideControls();
  };

  const seekBy = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
    video.currentTime = next;
    setCurrentTime(next);
    setControlsVisible(true);
    scheduleHideControls();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;

    // On Android APK, rotate smoothly between landscape fullscreen & portrait
    if (typeof window.ShareLinkNative?.setLandscapeFullscreen === 'function') {
      const nextLand = !isLandscapeFullscreen;
      window.ShareLinkNative.setLandscapeFullscreen(nextLand);
      setIsLandscapeFullscreen(nextLand);
      return;
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        try {
          (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
        } catch {
          // Ignore unlock errors
        }
      } else if (el?.requestFullscreen) {
        await el.requestFullscreen();
        try {
          await (
            screen.orientation as ScreenOrientation & {
              lock?: (o: string) => Promise<void>;
            }
          )?.lock?.('landscape');
        } catch {
          // Orientation lock unsupported on this browser
        }
      } else if (video?.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    } catch {
      // Fullscreen unavailable in restricted context
    }
  };

  const togglePip = async () => {
    if (nativePipSupported) {
      try {
        window.ShareLinkNative?.enterPipMode?.();
      } catch {
        // Native PiP unavailable
      }
      return;
    }
    const video = videoRef.current as HTMLVideoElement | null;
    if (!video || !webPipSupported || typeof video.requestPictureInPicture !== 'function') return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // PiP unavailable
    }
  };

  const formatBadge = info.extension || info.platformLabel;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;
  const isAudioThemeMode = audioOnly;

  const renderMetadataInline = (toneClass: string) => (
    <div className={`flex items-center gap-1.5 text-[11.5px] font-medium ${toneClass} min-w-0 truncate`}>
      <span className="font-mono-ltr font-semibold shrink-0">{formatBadge}</span>
      {isOfflineMedia && (
        <>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{t.offlineBadge}</span>
          {link.mediaSize ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-ltr tabular-nums shrink-0">
                <WesternDigits text={formatFileSize(link.mediaSize)} />
              </span>
            </>
          ) : null}
        </>
      )}
      {!audioOnly && resolvedStreams.length > 0 && (
        <>
          <span aria-hidden="true">·</span>
          <span className="font-mono-ltr tabular-nums shrink-0">{activeQualityLabel}</span>
        </>
      )}
      {hasQueue && (
        <>
          <span aria-hidden="true">·</span>
          <span className="font-mono-ltr tabular-nums shrink-0" dir="ltr">
            <WesternDigits text={`${queueIndex + 1}/${queue.length}`} />
          </span>
        </>
      )}
    </div>
  );

  const renderSpeedMenu = (isLightAdaptive: boolean, alignEnd: boolean) => (
    <div className="relative" data-player-menu>
      <button
        type="button"
        onClick={() => {
          setSpeedMenuOpen((v) => !v);
          setQualityMenuOpen(false);
          setSubtitleMenuOpen(false);
        }}
        aria-label={t.videoSpeedLabel}
        title={t.videoSpeedLabel}
        className={`h-10 min-w-[40px] px-2 rounded-xl text-[12px] font-bold font-mono-ltr tabular-nums flex items-center justify-center cursor-pointer transition-colors whitespace-nowrap ${
          speedMenuOpen
            ? 'th-accent-soft'
            : isLightAdaptive
              ? 'th-text hover:bg-[var(--th-pill-hover)]'
              : 'text-white/90 hover:bg-white/15'
        }`}
      >
        {playbackRate}x
      </button>
      {speedMenuOpen && (
        <div
          className={`absolute bottom-12 ${alignEnd ? 'end-0' : 'right-0'} w-32 rounded-2xl th-sheet shadow-2xl p-1.5 z-30`}
        >
          <div className="px-2.5 py-1 text-[11px] font-semibold th-muted text-center">
            {t.videoSpeedLabel}
          </div>
          {SPEED_OPTIONS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => {
                setPlaybackRate(spd);
                setSpeedMenuOpen(false);
              }}
              className={`w-full min-h-[36px] px-2.5 rounded-xl text-[12.5px] font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                playbackRate === spd ? 'th-accent-soft' : 'th-sheet-item'
              }`}
            >
              <span className="font-mono-ltr tabular-nums">{spd}x</span>
              {playbackRate === spd && <Check className="w-3.5 h-3.5 th-accent-text shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const renderExternalAction = (className: string, showLabel = false) => {
    if (isOfflineMedia && !canOpenExternalLocal) return null;
    const label = isOfflineMedia ? t.videoTryExternal : t.openInOriginalApp(info.platformLabel);
    return (
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if (isOfflineMedia && canOpenExternalLocal) {
            e.preventDefault();
            const launched = window.ShareLinkNative?.openInExternalPlayer?.(link.url, '', '');
            if (!launched) {
              showPlayerToast(t.playerExternalOpenFailed);
            }
          } else if (!isOfflineMedia && tryOpenInOriginalApp(link.url)) {
            e.preventDefault();
          }
        }}
        aria-label={label}
        title={label}
        className={className}
      >
        <ExternalLink className="w-4 h-4 shrink-0" />
        {showLabel && <span className="whitespace-nowrap">{label}</span>}
      </a>
    );
  };

  const canDirectDownload = Boolean(
    !isOfflineMedia &&
      info.kind === 'direct' &&
      /^https?:\/\//i.test(link.url.trim())
  );

  const canSendExternalLink = Boolean(
    !isOfflineMedia &&
      info.kind !== 'direct' &&
      /^https?:\/\//i.test(link.url.trim())
  );

  const handleDirectDownload = async () => {
    if (downloadState.active || !canDirectDownload) return;
    setDownloadState({ active: true, pct: 0 });
    const result = await downloadDirectMediaFile(
      link.url,
      link.title || info.extension || 'media',
      link.mediaMime || '',
      (pct) => {
        setDownloadState({ active: true, pct });
      }
    );
    setDownloadState({ active: false, pct: 0 });
    if (result.ok) {
      showPlayerToast(
        t.playerDownloadSavedToast(result.location || result.fileName || 'Downloads')
      );
    } else {
      showPlayerToast(t.playerDownloadFailedToast);
    }
  };

  const handleSendToExternalApp = () => {
    const ok = sendUrlToExternalApp(link.url, link.title, prefs.externalLinkApp);
    if (!ok) {
      showPlayerToast(t.playerSendToAppFailed);
    }
  };

  const renderDownloadOrHandoffAction = (className: string, showLabel = false) => {
    if (canDirectDownload) {
      const label = downloadState.active
        ? t.playerDownloadingLabel(downloadState.pct)
        : t.playerDownloadBtn;
      return (
        <button
          type="button"
          disabled={downloadState.active}
          onClick={() => void handleDirectDownload()}
          aria-label={label}
          title={label}
          className={className}
        >
          {downloadState.active ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Download className="w-4 h-4 shrink-0" />
          )}
          {showLabel ? (
            <span className="whitespace-nowrap">{label}</span>
          ) : (
            downloadState.active &&
            downloadState.pct >= 0 && (
              <span className="text-[10px] font-bold font-mono-ltr tabular-nums">
                {downloadState.pct}%
              </span>
            )
          )}
        </button>
      );
    }
    if (canSendExternalLink) {
      const label = prefs.externalLinkApp
        ? t.playerSendToAppNamed(prefs.externalLinkApp.label)
        : t.playerSendToAppBtn;
      return (
        <button
          type="button"
          onClick={handleSendToExternalApp}
          aria-label={label}
          title={label}
          className={className}
        >
          <Send className="w-4 h-4 shrink-0" />
          {showLabel && <span className="whitespace-nowrap">{label}</span>}
        </button>
      );
    }
    return null;
  };

  const videoChromeVisible =
    !controlsLocked &&
    (!isNativePlayerMode ||
      hasError ||
      !isPlaying ||
      controlsVisible ||
      queueOpen ||
      timestampsOpen ||
      sleepMenuOpen ||
      filtersMenuOpen ||
      repeatLimitModalOpen ||
      speedMenuOpen ||
      qualityMenuOpen);

  const cycleAbLoop = () => {
    const tNow = videoRef.current?.currentTime ?? currentTime;
    if (loopA === null) {
      setLoopA(tNow);
      setLoopB(null);
    } else if (loopB === null) {
      if (tNow > loopA + 0.5) {
        setLoopB(tNow);
      } else {
        setLoopA(tNow);
      }
    } else {
      setLoopA(null);
      setLoopB(null);
    }
  };

  const abLoopBadgeText =
    loopA !== null && loopB !== null
      ? t.playerAbLoopActive(formatTime(loopA), formatTime(loopB))
      : loopA !== null
        ? t.playerAbLoopSetB
        : t.playerAbLoopSetA;

  const cycleAspectMode = () => {
    setAspectMode((prev) =>
      prev === 'contain' ? 'cover' : prev === 'cover' ? 'fill' : 'contain'
    );
  };

  const aspectModeLabel =
    aspectMode === 'cover'
      ? t.playerAspectCover
      : aspectMode === 'fill'
        ? t.playerAspectFill
        : t.playerAspectContain;

  const getFilterMeta = (preset: AudioFilterPreset): { label: string; desc: string } => {
    switch (preset) {
      case 'denoise':
        return { label: t.playerFilterDenoise, desc: t.playerFilterDenoiseDesc };
      case 'dereverb':
        return { label: t.playerFilterDereverb, desc: t.playerFilterDereverbDesc };
      case 'voice':
        return { label: t.playerFilterVoice, desc: t.playerFilterVoiceDesc };
      case 'bass':
        return { label: t.playerFilterBass, desc: t.playerFilterBassDesc };
      case 'night':
        return { label: t.playerFilterNight, desc: t.playerFilterNightDesc };
      case 'custom':
        return { label: t.playerFilterCustom, desc: t.playerFilterCustomDesc };
      default:
        return { label: t.playerFilterOff, desc: t.playerFilterOffDesc };
    }
  };

  const applyAudioGraph = (
    nextBoost: 100 | 150 | 200,
    nextFilter: AudioFilterPreset,
    silent = false,
    nextEqGains: EqBandGains = customEqGains
  ): boolean => {
    const el = videoRef.current;
    if (!el) return false;
    const needsGraph = nextBoost > 100 || nextFilter !== 'off';
    if (!needsGraph && !audioNodesRef.current) {
      return true;
    }
    // Never call createMediaElementSource on a cross-origin no-CORS element (it would output silence)
    if (
      disableOfflineCors &&
      activeStreamUrl &&
      !activeStreamUrl.startsWith('blob:') &&
      !activeStreamUrl.startsWith(window.location.origin)
    ) {
      return false;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        if (!silent) showPlayerToast(t.playerAudioBoostBlocked);
        return false;
      }

      let nodes = audioNodesRef.current;
      if (!nodes || nodes.el !== el) {
        if (nodes && nodes.el !== el) {
          void nodes.ctx.close().catch(() => {});
          audioNodesRef.current = null;
        }
        let ctx: AudioContext;
        try {
          // Larger buffer prevents audio stuttering/crackling on Android WebView
          ctx = new AudioCtx({ latencyHint: 'playback' });
        } catch {
          ctx = new AudioCtx();
        }
        const source = ctx.createMediaElementSource(el);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.Q.value = 0.707;
        const mud = ctx.createBiquadFilter();
        mud.type = 'peaking';
        mud.frequency.value = 260;
        mud.Q.value = 1.1;
        const voice = ctx.createBiquadFilter();
        voice.type = 'peaking';
        voice.frequency.value = 2800;
        voice.Q.value = 1.0;
        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = 'lowshelf';
        lowShelf.frequency.value = 95;
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        highShelf.frequency.value = 5500;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 0.707;

        const eqNodes = EQ_BAND_FREQUENCIES.map((freq, idx) => {
          const band = ctx.createBiquadFilter();
          band.type = idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
          band.frequency.value = freq;
          if (band.type === 'peaking') band.Q.value = 1.2;
          band.gain.value = 0;
          return band;
        }) as [BiquadFilterNode, BiquadFilterNode, BiquadFilterNode, BiquadFilterNode, BiquadFilterNode];

        const comp = ctx.createDynamicsCompressor();
        const gain = ctx.createGain();

        source.connect(hp);
        hp.connect(mud);
        mud.connect(voice);
        voice.connect(lowShelf);
        lowShelf.connect(highShelf);
        highShelf.connect(lp);
        lp.connect(eqNodes[0]);
        eqNodes[0].connect(eqNodes[1]);
        eqNodes[1].connect(eqNodes[2]);
        eqNodes[2].connect(eqNodes[3]);
        eqNodes[3].connect(eqNodes[4]);
        eqNodes[4].connect(gain);
        gain.connect(comp);
        comp.connect(ctx.destination);

        nodes = { ctx, el, source, hp, mud, voice, lowShelf, highShelf, lp, eq: eqNodes, comp, gain };
        audioNodesRef.current = nodes;
      }

      el.volume = 1;
      el.muted = false;
      if (nodes.ctx.state === 'suspended') {
        void nodes.ctx.resume().catch(() => {});
      }

      const now = nodes.ctx.currentTime;
      const smooth = 0.04;

      // Preset filter tuning
      let hpFreq = 20;
      let mudGain = 0;
      let voiceFreq = 2800;
      let voiceGain = 0;
      let lowGain = 0;
      let highGain = 0;
      let lpFreq = 20000;
      let compThresh = -3;
      let compKnee = 8;
      let compRatio = 10;
      let compAttack = 0.003;
      let compRelease = 0.14;

      switch (nextFilter) {
        case 'denoise':
          hpFreq = 110;
          mudGain = -2.5;
          voiceFreq = 2600;
          voiceGain = 2.5;
          lpFreq = 7200;
          compThresh = -14;
          compKnee = 18;
          compRatio = 3.5;
          break;
        case 'dereverb':
          hpFreq = 135;
          mudGain = -6;
          voiceFreq = 3200;
          voiceGain = 3.5;
          lpFreq = 7500;
          compThresh = -18;
          compKnee = 14;
          compRatio = 4;
          compAttack = 0.004;
          compRelease = 0.1;
          break;
        case 'voice':
          hpFreq = 85;
          mudGain = -2;
          voiceFreq = 2800;
          voiceGain = 4;
          highGain = 1.5;
          compThresh = -16;
          compKnee = 20;
          compRatio = 3;
          break;
        case 'bass':
          hpFreq = 32;
          lowGain = 6.5;
          voiceFreq = 3000;
          voiceGain = 1.5;
          compThresh = -6;
          compKnee = 10;
          compRatio = 8;
          break;
        case 'night':
          hpFreq = 75;
          highGain = -4.5;
          lpFreq = 9500;
          compThresh = -24;
          compKnee = 28;
          compRatio = 5.5;
          compAttack = 0.008;
          compRelease = 0.22;
          break;
        case 'custom':
          compThresh = -6;
          compKnee = 12;
          compRatio = 6;
          break;
        default:
          break;
      }

      nodes.hp.frequency.setTargetAtTime(hpFreq, now, smooth);
      nodes.mud.gain.setTargetAtTime(mudGain, now, smooth);
      nodes.voice.frequency.setTargetAtTime(voiceFreq, now, smooth);
      nodes.voice.gain.setTargetAtTime(voiceGain, now, smooth);
      nodes.lowShelf.gain.setTargetAtTime(lowGain, now, smooth);
      nodes.highShelf.gain.setTargetAtTime(highGain, now, smooth);
      nodes.lp.frequency.setTargetAtTime(lpFreq, now, smooth);
      for (let i = 0; i < 5; i++) {
        const bandGain = nextFilter === 'custom' ? nextEqGains[i] || 0 : 0;
        nodes.eq[i].gain.setTargetAtTime(bandGain, now, smooth);
      }
      nodes.comp.threshold.setTargetAtTime(compThresh, now, smooth);
      nodes.comp.knee.setTargetAtTime(compKnee, now, smooth);
      nodes.comp.ratio.setTargetAtTime(compRatio, now, smooth);
      nodes.comp.attack.setTargetAtTime(compAttack, now, smooth);
      nodes.comp.release.setTargetAtTime(compRelease, now, smooth);

      const baseGain = nextBoost === 200 ? 2.55 : nextBoost === 150 ? 1.75 : 1;
      const gainLevel = duckedRef.current ? baseGain * 0.25 : baseGain;
      nodes.gain.gain.setTargetAtTime(gainLevel, now, smooth);
      return true;
    } catch {
      if (!silent) showPlayerToast(t.playerAudioBoostBlocked);
      return false;
    }
  };

  const applyAudioBoost = (nextBoost: 100 | 150 | 200) => {
    const ok = applyAudioGraph(nextBoost, audioFilter, false);
    if (ok) {
      setAudioBoostPct(nextBoost);
      showPlayerToast(`${t.playerAudioBoostLabel}: ${nextBoost}%`);
    } else {
      setAudioBoostPct(100);
    }
  };

  const handleSelectAudioFilter = (preset: AudioFilterPreset) => {
    const ok = applyAudioGraph(audioBoostPct, preset, false);
    if (ok || preset === 'off') {
      setAudioFilter(preset);
      const meta = getFilterMeta(preset);
      showPlayerToast(meta.label);
    }
    if (preset !== 'custom') {
      setFiltersMenuOpen(false);
    }
  };

  const handleEqBandChange = (bandIndex: number, nextDb: number) => {
    const updated = [...customEqGains] as EqBandGains;
    updated[bandIndex] = nextDb;
    setCustomEqGains(updated);
    if (audioFilter !== 'custom') {
      setAudioFilter('custom');
    }
    applyAudioGraph(audioBoostPct, 'custom', true, updated);
  };

  const handleResetEq = () => {
    const zero: EqBandGains = [...DEFAULT_EQ_GAINS] as EqBandGains;
    setCustomEqGains(zero);
    applyAudioGraph(audioBoostPct, 'custom', true, zero);
  };

  const cycleAudioBoost = () => {
    const next: 100 | 150 | 200 =
      audioBoostPct === 100 ? 150 : audioBoostPct === 150 ? 200 : 100;
    applyAudioBoost(next);
  };

  const showUnlockHintTemporarily = () => {
    setUnlockHintVisible(true);
    if (unlockHintTimerRef.current !== null) {
      window.clearTimeout(unlockHintTimerRef.current);
    }
    unlockHintTimerRef.current = window.setTimeout(() => {
      setUnlockHintVisible(false);
      unlockHintTimerRef.current = null;
    }, 2600);
  };

  const clearHold2xTimer = () => {
    if (hold2xTimerRef.current !== null) {
      window.clearTimeout(hold2xTimerRef.current);
      hold2xTimerRef.current = null;
    }
  };

  const endHold2x = () => {
    clearHold2xTimer();
    if (isHolding2x) {
      setIsHolding2x(false);
      if (videoRef.current) {
        videoRef.current.playbackRate = savedRateBeforeHoldRef.current;
      }
    }
  };

  const hasNativeBrightness =
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.setScreenBrightness === 'function';

  const showGestureHud = (kind: 'brightness' | 'volume', value: number) => {
    if (gestureHudTimerRef.current !== null) {
      window.clearTimeout(gestureHudTimerRef.current);
      gestureHudTimerRef.current = null;
    }
    setGestureHud({ kind, value });
  };

  const scheduleHideGestureHud = () => {
    if (gestureHudTimerRef.current !== null) {
      window.clearTimeout(gestureHudTimerRef.current);
    }
    gestureHudTimerRef.current = window.setTimeout(() => {
      setGestureHud(null);
      gestureHudTimerRef.current = null;
    }, 650);
  };

  const handleStageTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (audioOnly || !isNativePlayerMode || hasError || controlsLocked) return;
    if (e.touches.length !== 1) {
      gestureRef.current = null;
      endHold2x();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, [data-player-menu]')) return;
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.height || !rect.width) return;
    // Leave top & bottom edge zones free for Android system shade / gesture navigation
    if (touch.clientY < rect.top + 44 || touch.clientY > rect.bottom - 44) return;
    const isLeftHalf = touch.clientX < rect.left + rect.width / 2;
    const side: 'brightness' | 'volume' = isLeftHalf ? 'brightness' : 'volume';
    let startValue = isLeftHalf ? brightness : isMuted ? 0 : volume;
    if (side === 'brightness' && typeof window.ShareLinkNative?.getScreenBrightness === 'function') {
      try {
        const cur = window.ShareLinkNative.getScreenBrightness();
        if (Number.isFinite(cur)) startValue = Math.max(0.05, Math.min(1, cur));
      } catch {
        // Fallback to state brightness
      }
    } else if (side === 'volume' && typeof window.ShareLinkNative?.getDeviceVolume === 'function') {
      try {
        const cur = window.ShareLinkNative.getDeviceVolume();
        if (Number.isFinite(cur)) startValue = Math.max(0, Math.min(1, cur));
      } catch {
        // Fallback to HTML5 volume
      }
    }
    gestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      side,
      startValue,
      height: rect.height,
      active: false,
    };
    clearHold2xTimer();
    if (isPlaying && videoRef.current) {
      hold2xTimerRef.current = window.setTimeout(() => {
        hold2xTimerRef.current = null;
        if (!gestureRef.current?.active && videoRef.current && !controlsLocked) {
          savedRateBeforeHoldRef.current = playbackRate;
          videoRef.current.playbackRate = 2;
          suppressNextTapRef.current = true;
          setIsHolding2x(true);
          try {
            navigator.vibrate?.(10);
          } catch {
            // Vibration unavailable
          }
        }
      }, 380);
    }
  };

  const handleStageTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const st = gestureRef.current;
    if (!st || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - st.startX;
    const dy = st.startY - touch.clientY; // positive = swipe up = increase
    if (!st.active) {
      if (Math.abs(dy) < 12 && Math.abs(dx) < 12) return;
      clearHold2xTimer();
      if (Math.abs(dy) > Math.abs(dx) * 1.25) {
        st.active = true;
      } else {
        gestureRef.current = null;
        return;
      }
    }
    if (isHolding2x) return;
    suppressNextTapRef.current = true;
    const sensitivity = Math.max(180, st.height * 0.6);
    const delta = dy / sensitivity;
    if (st.side === 'brightness') {
      const next = Math.max(0.05, Math.min(1, st.startValue + delta));
      setBrightness(next);
      window.ShareLinkNative?.setScreenBrightness?.(next);
      showGestureHud('brightness', next);
    } else {
      const next = Math.max(0, Math.min(1, st.startValue + delta));
      setVolume(next);
      setIsMuted(next <= 0.005);
      if (videoRef.current) {
        videoRef.current.volume = next;
        videoRef.current.muted = next <= 0.005;
      }
      window.ShareLinkNative?.setDeviceVolume?.(next);
      showGestureHud('volume', next);
    }
  };

  const handleStageTouchEnd = () => {
    const wasHolding = isHolding2x;
    endHold2x();
    if (gestureRef.current?.active || wasHolding) {
      scheduleHideGestureHud();
      window.setTimeout(() => {
        suppressNextTapRef.current = false;
      }, 220);
    }
    gestureRef.current = null;
  };

  return (
    <>
      <input
        ref={subtitleInputRef}
        type="file"
        accept=".srt,.vtt,text/vtt,application/x-subrip"
        onChange={(e) => void handleSubtitleFileChange(e)}
        className="hidden"
      />
      {/* Keep single VideoPlayer container mounted when minimized so audio never drops */}
      <div
        ref={containerRef}
        role="dialog"
        aria-modal={!minimized}
        aria-hidden={minimized}
        aria-label={link.title}
        dir={dir}
        className={
          minimized
            ? 'fixed w-px h-px opacity-0 pointer-events-none overflow-hidden -top-[9999px]'
            : isAudioThemeMode
              ? 'fixed inset-0 z-[70] th-page flex flex-col select-none'
              : 'fixed inset-0 z-[70] bg-black text-white flex flex-col select-none'
        }
      >
        {/* Top Bar: Clean 1-row layout tailored separately for Audio (themed) vs Video (cinema overlay) */}
        {!isNativePipActive && (
          audioOnly ? (
              <header className="flex items-center justify-between gap-2 px-3.5 sm:px-5 py-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] shrink-0 z-20">
                <button
                  type="button"
                  onClick={() => (isNativePlayerMode ? setMinimized(true) : handleClose())}
                  aria-label={isNativePlayerMode ? t.videoMinimizeLabel : t.close}
                  title={isNativePlayerMode ? t.videoMinimizeLabel : t.close}
                  className="w-11 h-11 rounded-full th-pill flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  {isNativePlayerMode ? (
                    <ChevronDown className="w-5 h-5" />
                  ) : (
                    <X className="w-5 h-5" />
                  )}
                </button>

                <div className="flex-1 min-w-0 flex justify-center px-1">
                  {renderMetadataInline('th-muted')}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isLocalAudio && (
                    <button
                      type="button"
                      onClick={handleToggleAudioOnly}
                      aria-label={t.videoBgAudioLabel}
                      title={t.videoBgAudioLabel}
                      className="w-10 h-10 rounded-full th-accent-soft flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  )}
                  {renderDownloadOrHandoffAction(
                    `h-10 ${downloadState.active ? 'px-2.5 gap-1' : 'w-10'} rounded-full th-pill flex items-center justify-center cursor-pointer transition-colors shrink-0`
                  )}
                  {renderExternalAction(
                    'w-10 h-10 rounded-full th-pill flex items-center justify-center cursor-pointer transition-colors'
                  )}
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label={t.close}
                    title={t.close}
                    className="w-11 h-11 rounded-full th-pill flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </header>
            ) : (
              <header
                className={`flex items-center gap-2 px-3 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-6 bg-gradient-to-b from-black/80 via-black/38 to-transparent shrink-0 z-20 transition-all duration-300 ease-out ${
                  isNativePlayerMode && !hasError ? 'absolute top-0 inset-x-0' : 'pb-2.5'
                } ${
                  videoChromeVisible
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 -translate-y-2 pointer-events-none'
                }`}
              >
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={t.close}
                  className="w-10 h-10 rounded-full bg-black/40 border border-white/12 hover:bg-white/20 backdrop-blur-md shadow-sm flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>

                {isNativePlayerMode && (
                  <button
                    type="button"
                    onClick={() => setMinimized(true)}
                    aria-label={t.videoMinimizeLabel}
                    title={t.videoMinimizeLabel}
                    className="w-10 h-10 rounded-full bg-black/40 border border-white/12 hover:bg-white/20 backdrop-blur-md shadow-sm flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                )}

                <div className="flex-1 min-w-0 px-0.5">
                  <h2 className="text-[14px] sm:text-[15px] font-bold leading-tight truncate">
                    {link.title}
                  </h2>
                  <div className="mt-0.5">{renderMetadataInline('text-white/70')}</div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {hasQueue && (
                    <button
                      type="button"
                      onClick={() => setQueueOpen((v) => !v)}
                      aria-pressed={queueOpen}
                      aria-label={t.queueTitle(queueIndex + 1, queue.length)}
                      title={t.queueTitle(queueIndex + 1, queue.length)}
                      className={`h-10 px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors backdrop-blur-md border whitespace-nowrap shrink-0 shadow-sm ${
                        queueOpen
                          ? 'th-cta border-transparent'
                          : 'bg-black/40 border-white/12 hover:bg-white/20 text-white'
                      }`}
                    >
                      <ListVideo className="w-4 h-4 shrink-0" />
                      <span className="font-mono-ltr tabular-nums inline-block" dir="ltr">
                        <WesternDigits text={`${queueIndex + 1}/${queue.length}`} />
                      </span>
                    </button>
                  )}

                  {!isLocalAudio && (
                    <button
                      type="button"
                      onClick={handleToggleAudioOnly}
                      aria-pressed={audioOnly}
                      aria-label={t.videoBgAudioLabel}
                      title={t.videoBgAudioLabel}
                      className="w-10 h-10 rounded-full bg-black/40 border border-white/12 hover:bg-white/20 backdrop-blur-md shadow-sm text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    >
                      <Headphones className="w-4 h-4" />
                    </button>
                  )}

                  {nativePipSupported && (
                    <button
                      type="button"
                      onClick={() => void togglePip()}
                      aria-label={t.videoPipLabel}
                      title={t.videoPipLabel}
                      className="w-10 h-10 rounded-full bg-black/40 border border-white/12 hover:bg-white/20 backdrop-blur-md shadow-sm text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    >
                      <PictureInPicture2 className="w-4 h-4" />
                    </button>
                  )}

                  {!isNativePlayerMode && info.kind === 'youtube' && renderSubtitleMenu('top')}

                  {!isNativePlayerMode && qualityOptions.length > 0 && (
                    <div className="relative shrink-0" data-player-menu>
                      <button
                        type="button"
                        onClick={() => {
                          setQualityMenuOpen((v) => !v);
                          setSubtitleMenuOpen(false);
                        }}
                        className="h-10 px-2.5 rounded-full bg-black/45 hover:bg-white/20 backdrop-blur-sm text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Settings className="w-4 h-4" />
                        <span className="font-mono-ltr tabular-nums">{activeQualityLabel}</span>
                      </button>
                      {qualityMenuOpen && (
                        <div className="absolute end-0 mt-2 w-56 rounded-2xl th-sheet shadow-2xl p-1.5 z-30">
                          <div className="px-2.5 py-1 text-[11px] font-semibold th-muted">
                            {t.videoQualityLabel}
                          </div>
                          {qualityOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSelectQuality(opt)}
                              className={`w-full min-h-[38px] px-2.5 rounded-xl text-[13px] font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                selectedQuality === opt.id ? 'th-accent-soft' : 'th-sheet-item'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {selectedQuality === opt.id && (
                                <Check className="w-4 h-4 th-accent-text shrink-0" />
                              )}
                            </button>
                          ))}
                          <p className="px-2.5 pt-2 pb-1 text-[11px] th-muted leading-snug border-t border-[var(--th-border)] mt-1">
                            {t.videoQualityEmbedNote}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {renderDownloadOrHandoffAction(
                    `h-10 ${downloadState.active ? 'px-2.5 gap-1' : 'w-10'} rounded-full bg-black/45 hover:bg-white/20 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer transition-colors shrink-0`
                  )}
                  {renderExternalAction(
                    'w-10 h-10 rounded-full bg-black/45 hover:bg-white/20 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer transition-colors shrink-0'
                  )}
                </div>
              </header>
            )
          )}

        {/* Main Player Stage */}
        <div
          className={`flex-1 min-h-0 relative flex flex-col items-center justify-center overflow-hidden ${
            isAudioThemeMode ? '' : 'bg-black'
          }`}
        >
          {resolving ? (
            <div className={`flex flex-col items-center gap-3 ${isAudioThemeMode ? 'th-muted' : 'text-white/80'}`}>
              <Loader2 className="w-8 h-8 animate-spin" />
              <span className="text-sm font-medium">{t.videoLoading}</span>
            </div>
          ) : hasError ? (
            <div className="max-w-sm mx-auto px-6 text-center space-y-4">
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto ${
                  audioOnly ? 'bg-rose-500/12 text-rose-500' : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                <AlertCircle className="w-7 h-7" />
              </div>
              <p
                className={`text-[14.5px] leading-relaxed ${
                  audioOnly ? 'th-text' : 'text-white/85'
                }`}
              >
                {isOfflineMedia ? t.localMediaMissingError : t.videoPlaybackError}
              </p>
              {isOfflineMedia && mediaErrorCode !== null && (
                <p
                  className={`text-[11.5px] font-mono-ltr ${audioOnly ? 'th-muted' : 'text-white/45'}`}
                  dir="ltr"
                >
                  Error {mediaErrorCode}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {isOfflineMedia && (
                  <button
                    type="button"
                    onClick={() => {
                      window.ShareLinkNative?.requestMediaPermissions?.();
                      setHasError(false);
                      setMediaErrorCode(null);
                      setIsBuffering(true);
                      window.setTimeout(() => setLocalRetryTick((n) => n + 1), 350);
                    }}
                    className="min-h-[44px] px-6 rounded-full th-cta text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-md"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>{t.retry}</span>
                  </button>
                )}
                {renderExternalAction(
                  audioOnly
                    ? 'min-h-[44px] px-6 rounded-full th-pill text-sm font-semibold inline-flex items-center gap-2 transition-colors'
                    : 'min-h-[44px] px-6 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors',
                  true
                )}
              </div>
            </div>
          ) : isNativePlayerMode ? (
            <div
              className={`relative w-full h-full flex flex-col items-center justify-center ${
                audioOnly ? '' : 'touch-none'
              }`}
              onTouchStart={handleStageTouchStart}
              onTouchMove={handleStageTouchMove}
              onTouchEnd={handleStageTouchEnd}
              onTouchCancel={handleStageTouchEnd}
              onClick={(e) => {
                if (audioOnly) return;
                if ((e.target as HTMLElement).closest('button, input, a, [data-player-menu]')) return;
                if (controlsLocked) {
                  showUnlockHintTemporarily();
                  return;
                }
                if (suppressNextTapRef.current) {
                  suppressNextTapRef.current = false;
                  return;
                }
                const rect = e.currentTarget.getBoundingClientRect();
                const isLeftHalf = e.clientX < rect.left + rect.width / 2;
                const side: 'left' | 'right' = isLeftHalf ? 'left' : 'right';
                const now = Date.now();
                const last = lastTapRef.current;
                const isRapidSameSide =
                  Boolean(last && last.side === side && now - last.time < 320);

                if (isRapidSameSide) {
                  if (singleTapTimerRef.current !== null) {
                    window.clearTimeout(singleTapTimerRef.current);
                    singleTapTimerRef.current = null;
                  }
                  lastTapRef.current = { time: now, side };
                  seekBy(side === 'right' ? skipSeconds : -skipSeconds);
                  try {
                    navigator.vibrate?.(12);
                  } catch {
                    // Vibration unavailable
                  }
                  setDoubleTapHud((prev) => ({
                    side,
                    seconds:
                      prev && prev.side === side ? prev.seconds + skipSeconds : skipSeconds,
                    key: (prev?.key || 0) + 1,
                  }));
                  if (doubleTapHudTimerRef.current !== null) {
                    window.clearTimeout(doubleTapHudTimerRef.current);
                  }
                  doubleTapHudTimerRef.current = window.setTimeout(() => {
                    setDoubleTapHud(null);
                    doubleTapHudTimerRef.current = null;
                  }, 750);
                  return;
                }

                lastTapRef.current = { time: now, side };
                if (singleTapTimerRef.current !== null) {
                  window.clearTimeout(singleTapTimerRef.current);
                }
                singleTapTimerRef.current = window.setTimeout(() => {
                  singleTapTimerRef.current = null;
                  setQualityMenuOpen(false);
                  setSpeedMenuOpen(false);
                  setSubtitleMenuOpen(false);
                  setControlsVisible((v) => !v);
                }, 230);
              }}
            >
              {isLocalAudio ? (
                <audio
                  key={isOfflineMedia && disableOfflineCors ? 'audio-nocors' : 'audio-cors'}
                  ref={(el) => {
                    videoRef.current = el;
                  }}
                  crossOrigin={isOfflineMedia && !disableOfflineCors ? 'anonymous' : undefined}
                  preload="auto"
                  onPlay={() => {
                    setIsPlaying(true);
                    setStoppedByLimitNotice(false);
                    if (audioBoostPct > 100 || audioFilter !== 'off') {
                      applyAudioGraph(audioBoostPct, audioFilter, true);
                    }
                  }}
                  onPause={() => {
                    setIsPlaying(false);
                    persistCurrentProgress(false);
                  }}
                  onEnded={handleMediaEnded}
                  onWaiting={() => setIsBuffering(true)}
                  onPlaying={() => setIsBuffering(false)}
                  onCanPlay={() => setIsBuffering(false)}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (loopA !== null && loopB !== null && v.currentTime >= loopB) {
                      v.currentTime = loopA;
                      setCurrentTime(loopA);
                      return;
                    }
                    setCurrentTime(v.currentTime);
                    if (v.buffered.length > 0) {
                      setBufferedEnd(v.buffered.end(v.buffered.length - 1));
                    }
                    const floored = Math.floor(v.currentTime);
                    if (
                      onSaveProgress &&
                      floored > 0 &&
                      floored - lastSavedSecRef.current >= 15 &&
                      Number.isFinite(v.duration) &&
                      v.duration > 0
                    ) {
                      lastSavedSecRef.current = floored;
                      const done = v.currentTime >= v.duration * 0.9;
                      onSaveProgress(
                        link.id,
                        done ? v.duration : v.currentTime,
                        v.duration,
                        done ? true : undefined
                      );
                    }
                  }}
                  onDurationChange={(e) => {
                    setDuration(e.currentTarget.duration || 0);
                  }}
                  onError={(e) => {
                    const errCode = e.currentTarget.error?.code ?? null;
                    if (
                      isOfflineMedia &&
                      !disableOfflineCors &&
                      (errCode === 4 || errCode === 2)
                    ) {
                      setDisableOfflineCors(true);
                      setHasError(false);
                      setIsBuffering(true);
                      return;
                    }
                    setMediaErrorCode(errCode);
                    setIsBuffering(false);
                    setHasError(true);
                  }}
                  className="hidden"
                />
              ) : (
                <video
                  key={isOfflineMedia && disableOfflineCors ? 'video-nocors' : 'video-cors'}
                  ref={(el) => {
                    videoRef.current = el;
                  }}
                  crossOrigin={isOfflineMedia && !disableOfflineCors ? 'anonymous' : undefined}
                  playsInline
                  preload={isOfflineMedia ? 'auto' : 'metadata'}
                  poster={link.img || undefined}
                  onPlay={() => {
                    setIsPlaying(true);
                    setStoppedByLimitNotice(false);
                    if (audioBoostPct > 100 || audioFilter !== 'off') {
                      applyAudioGraph(audioBoostPct, audioFilter, true);
                    }
                  }}
                  onPause={() => {
                    setIsPlaying(false);
                    persistCurrentProgress(false);
                  }}
                  onEnded={handleMediaEnded}
                  onWaiting={() => setIsBuffering(true)}
                  onPlaying={() => setIsBuffering(false)}
                  onCanPlay={() => setIsBuffering(false)}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (loopA !== null && loopB !== null && v.currentTime >= loopB) {
                      v.currentTime = loopA;
                      setCurrentTime(loopA);
                      return;
                    }
                    setCurrentTime(v.currentTime);
                    if (v.buffered.length > 0) {
                      setBufferedEnd(v.buffered.end(v.buffered.length - 1));
                    }
                    const floored = Math.floor(v.currentTime);
                    if (
                      onSaveProgress &&
                      floored > 0 &&
                      floored - lastSavedSecRef.current >= 15 &&
                      Number.isFinite(v.duration) &&
                      v.duration > 0
                    ) {
                      lastSavedSecRef.current = floored;
                      const done = v.currentTime >= v.duration * 0.9;
                      onSaveProgress(
                        link.id,
                        done ? v.duration : v.currentTime,
                        v.duration,
                        done ? true : undefined
                      );
                    }
                  }}
                  onDurationChange={(e) => {
                    setDuration(e.currentTarget.duration || 0);
                  }}
                  onError={(e) => {
                    const errCode = e.currentTarget.error?.code ?? null;
                    if (
                      isOfflineMedia &&
                      !disableOfflineCors &&
                      (errCode === 4 || errCode === 2)
                    ) {
                      setDisableOfflineCors(true);
                      setHasError(false);
                      setIsBuffering(true);
                      return;
                    }
                    if (
                      resolvedEmbedUrl &&
                      info.kind !== 'direct' &&
                      info.kind !== 'hls' &&
                      !isOfflineMedia
                    ) {
                      setActiveStreamUrl('');
                    } else {
                      setMediaErrorCode(errCode);
                      setIsBuffering(false);
                      setHasError(true);
                    }
                  }}
                  className={
                    audioOnly
                      ? 'absolute w-px h-px opacity-0 pointer-events-none'
                      : `w-full h-full max-h-full bg-black ${
                          aspectMode === 'cover'
                            ? 'object-cover'
                            : aspectMode === 'fill'
                              ? 'object-fill'
                              : 'object-contain'
                        }`
                  }
                />
              )}

              {/* External SRT/VTT subtitle overlay for native video */}
              {!audioOnly && activeSubtitleText && (
                <div
                  aria-live="polite"
                  className={`pointer-events-none absolute inset-x-4 z-20 flex justify-center transition-all duration-200 ${
                    controlsVisible ? 'bottom-28 sm:bottom-32' : 'bottom-6 sm:bottom-10'
                  }`}
                >
                  <div
                    dir="auto"
                    className="max-w-[92%] px-3.5 py-1.5 rounded-xl bg-black/75 text-white text-[14.5px] sm:text-[16px] font-semibold leading-snug text-center whitespace-pre-line shadow-lg"
                  >
                    {activeSubtitleText}
                  </div>
                </div>
              )}

              {/* Web brightness dim overlay (Android uses real window screenBrightness) */}
              {!audioOnly && !hasNativeBrightness && brightness < 0.99 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 bg-black transition-opacity duration-75"
                  style={{ opacity: Math.min(0.78, (1 - brightness) * 0.82) }}
                />
              )}

              {/* Hold-to-2x speed floating badge */}
              {!audioOnly && isHolding2x && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 shadow-xl"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span>{t.playerHold2xBadge}</span>
                </div>
              )}

              {/* Controls locked overlay pill */}
              {!audioOnly && controlsLocked && (
                <div
                  className={`absolute top-1/2 left-4 z-40 transition-opacity duration-200 ${
                    unlockHintVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setControlsLocked(false);
                      setUnlockHintVisible(false);
                      setControlsVisible(true);
                    }}
                    className="min-h-[42px] px-3.5 rounded-full bg-black/80 backdrop-blur-md border border-white/25 text-white text-[12.5px] font-bold inline-flex items-center gap-2 shadow-2xl cursor-pointer"
                  >
                    <Unlock className="w-4 h-4 text-amber-400" />
                    <span>{t.playerUnlockControlsLabel}</span>
                  </button>
                </div>
              )}

              {/* YouTube-style Double-Tap -10s / +10s Seek Ripple HUD */}
              {!audioOnly && doubleTapHud && (
                <div
                  key={doubleTapHud.key}
                  aria-live="polite"
                  className={`pointer-events-none absolute inset-y-0 z-25 w-[42%] flex items-center justify-center ${
                    doubleTapHud.side === 'left'
                      ? 'left-0 rounded-r-full bg-gradient-to-r from-black/45 to-transparent'
                      : 'right-0 rounded-l-full bg-gradient-to-l from-black/45 to-transparent'
                  }`}
                >
                  <div className="px-4 py-2.5 rounded-2xl bg-black/65 border border-white/15 backdrop-blur-md shadow-xl text-white flex flex-col items-center gap-1 animate-pulse">
                    {doubleTapHud.side === 'left' ? (
                      <RotateCcw className="w-6 h-6 text-white" />
                    ) : (
                      <RotateCw className="w-6 h-6 text-white" />
                    )}
                    <span className="text-[13px] font-bold font-mono-ltr tabular-nums" dir="ltr">
                      <WesternDigits
                        text={`${doubleTapHud.side === 'left' ? '-' : '+'}${doubleTapHud.seconds}s`}
                      />
                    </span>
                  </div>
                </div>
              )}

              {/* Centered VLC / MX Player style Brightness & Volume Gesture HUD */}
              {!audioOnly && gestureHud && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
                >
                  <div className="min-w-[148px] px-4 py-3 rounded-2xl bg-black/70 border border-white/15 backdrop-blur-md shadow-2xl text-white flex flex-col items-center gap-2">
                    <div className="flex items-center gap-2">
                      {gestureHud.kind === 'brightness' ? (
                        <Sun className="w-5 h-5 text-amber-300 shrink-0" />
                      ) : gestureHud.value <= 0.005 ? (
                        <VolumeX className="w-5 h-5 text-rose-300 shrink-0" />
                      ) : (
                        <Volume2 className="w-5 h-5 text-white shrink-0" />
                      )}
                      <span className="text-[12.5px] font-semibold">
                        {gestureHud.kind === 'brightness'
                          ? t.playerBrightnessLabel
                          : t.playerVolumeLabel}
                      </span>
                    </div>
                    <div className="w-28 h-1.5 rounded-full bg-white/20 overflow-hidden" dir="ltr">
                      <div
                        className="h-full rounded-full transition-[width] duration-75"
                        style={{
                          width: `${Math.round(gestureHud.value * 100)}%`,
                          background: 'var(--th-accent)',
                        }}
                      />
                    </div>
                    <span className="text-[13px] font-bold font-mono-ltr tabular-nums">
                      <WesternDigits text={`${Math.round(gestureHud.value * 100)}%`} />
                    </span>
                  </div>
                </div>
              )}

              {/* AUDIO MODE: 6 distinct famous-app-inspired layouts matching active theme */}
              {audioOnly ? (() => {
                const renderAudioNotices = () => (
                  <>
                    {resumedBannerSec !== null && !stoppedByLimitNotice && (
                      <div className="mt-3 px-3.5 py-1.5 rounded-full th-pill text-[12px] font-medium inline-flex items-center gap-2">
                        <span className="tabular-nums">
                          <WesternDigits text={t.resumedFromLabel(formatTime(resumedBannerSec))} />
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (videoRef.current) videoRef.current.currentTime = 0;
                            setCurrentTime(0);
                            setResumedBannerSec(null);
                          }}
                          className="th-accent-text font-bold hover:underline cursor-pointer"
                        >
                          {t.restartFromStartBtn}
                        </button>
                      </div>
                    )}

                    {stoppedByLimitNotice && (
                      <div className="mt-3 px-3.5 py-1.5 rounded-full bg-amber-500/90 text-black text-[12px] font-bold inline-flex items-center gap-2 max-w-[92%]">
                        <span className="truncate">{t.playLimitStoppedNotice}</span>
                        <button
                          type="button"
                          onClick={() => setStoppedByLimitNotice(false)}
                          aria-label={t.close}
                          className="w-5 h-5 rounded-full bg-black/15 hover:bg-black/25 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </>
                );

                const renderAudioMetaLine = (alignClass: string) => (
                  <div className={`mt-1.5 flex flex-wrap items-center ${alignClass} gap-x-1.5 gap-y-0.5 text-[12.5px] th-muted`}>
                    <span>{isLocalAudio ? formatBadge : t.videoBgAudioActive}</span>
                    {(sleepRemainingSec !== null || sleepEndOfTrack) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 th-accent-text font-semibold tabular-nums">
                          <Moon className="w-3 h-3 shrink-0" />
                          <WesternDigits
                            text={
                              sleepRemainingSec !== null
                                ? formatTime(sleepRemainingSec)
                                : t.playerSleepTimerEndOfTrack
                            }
                          />
                        </span>
                      </>
                    )}
                    {playLimitRemaining !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-500 tabular-nums">
                          <WesternDigits text={t.playLimitRemainingBadge(playLimitRemaining)} />
                        </span>
                      </>
                    )}
                  </div>
                );

                const renderAudioSeekbar = (variant: 'modern' | 'slim' | 'capsule' | 'flat') => {
                  const trackH =
                    variant === 'slim'
                      ? 'h-[3px]'
                      : variant === 'capsule'
                        ? 'h-2'
                        : variant === 'flat'
                          ? 'h-1.5 rounded-none'
                          : 'h-1.5';
                  const showKnob = variant !== 'capsule';
                  const knobSize = variant === 'slim' ? 'w-3 h-3 -ml-[6px]' : 'w-3.5 h-3.5 -ml-[7px]';
                  return (
                    <div className="space-y-1.5" dir="ltr">
                      <div className="relative h-7 flex items-center">
                        <div
                          className={`absolute inset-x-0 ${trackH} ${variant === 'flat' ? 'rounded-sm' : 'rounded-full'} bg-[var(--th-border)] overflow-hidden`}
                        >
                          <div
                            className="h-full bg-[var(--th-text-muted)]/30 transition-all"
                            style={{ width: `${bufferedPct}%` }}
                          />
                        </div>
                        <div
                          className={`absolute left-0 ${trackH} ${variant === 'flat' ? 'rounded-sm' : 'rounded-full'} bg-[var(--th-accent)] pointer-events-none`}
                          style={{ width: `${progressPct}%` }}
                        />
                        {loopA !== null && duration > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute h-2.5 bg-amber-400/50 border-x-2 border-amber-400 pointer-events-none rounded-sm"
                            style={{
                              left: `${Math.min(100, (loopA / duration) * 100)}%`,
                              width:
                                loopB !== null
                                  ? `${Math.max(1, ((loopB - loopA) / duration) * 100)}%`
                                  : '2px',
                            }}
                          />
                        )}
                        {showKnob && (
                          <span
                            aria-hidden="true"
                            className={`absolute ${knobSize} rounded-full bg-[var(--th-accent)] shadow-md ring-2 ring-[var(--th-surface-solid)] pointer-events-none`}
                            style={{ left: `${progressPct}%` }}
                          />
                        )}
                        <input
                          type="range"
                          min={0}
                          max={duration || 100}
                          step={0.1}
                          value={Math.min(currentTime, duration || 100)}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setCurrentTime(next);
                            if (videoRef.current) videoRef.current.currentTime = next;
                          }}
                          aria-label="Seek"
                          className="relative w-full h-7 opacity-0 cursor-pointer z-10"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[12px] font-mono-ltr tabular-nums th-muted">
                        <span>{formatTime(currentTime)}</span>
                        <span>{formatTime(duration)}</span>
                      </div>
                    </div>
                  );
                };

                const renderSeek10Btn = (delta: -10 | 10, cls = 'relative w-12 h-12 rounded-full th-icon-btn flex items-center justify-center cursor-pointer transition-colors') => {
                  const effectiveDelta = delta < 0 ? -skipSeconds : skipSeconds;
                  return (
                    <button
                      type="button"
                      onClick={() => seekBy(effectiveDelta)}
                      aria-label={
                        delta < 0
                          ? t.videoBackSeconds(skipSeconds)
                          : t.videoForwardSeconds(skipSeconds)
                      }
                      className={cls}
                    >
                      {delta < 0 ? (
                        <RotateCcw className="w-7 h-7 stroke-[1.75]" />
                      ) : (
                        <RotateCw className="w-7 h-7 stroke-[1.75]" />
                      )}
                      <span className="absolute text-[8.5px] font-bold font-mono-ltr leading-none pt-[2px] pointer-events-none">
                        {skipSeconds}
                      </span>
                    </button>
                  );
                };

                const renderPlayIcon = (size = 'w-7 h-7') =>
                  isBuffering ? (
                    <Loader2 className={`${size} animate-spin`} />
                  ) : isPlaying ? (
                    <Pause className={`${size} fill-current`} />
                  ) : (
                    <Play className={`${size} fill-current ms-0.5`} />
                  );

                const renderUtilityDock = (containerClass: string, includeSeek = false) => (
                  <div className={containerClass} dir="ltr">
                    {includeSeek && renderSeek10Btn(-10, 'relative h-10 min-w-[40px] flex-1 rounded-xl th-muted hover:bg-[var(--th-pill-hover)] flex items-center justify-center cursor-pointer transition-colors')}
                    {hasQueue && (
                      <button
                        type="button"
                        onClick={() => setShuffle((v) => !v)}
                        aria-pressed={shuffle}
                        aria-label={shuffle ? t.playerShuffleOn : t.playerShuffleOff}
                        title={shuffle ? t.playerShuffleOn : t.playerShuffleOff}
                        className={`h-10 min-w-[40px] flex-1 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                          shuffle ? 'th-accent-soft' : 'th-muted hover:bg-[var(--th-pill-hover)]'
                        }`}
                      >
                        <Shuffle className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={cycleRepeatMode}
                      aria-pressed={repeatMode !== 'off'}
                      aria-label={repeatAriaLabel}
                      title={repeatAriaLabel}
                      className={`h-10 min-w-[40px] flex-1 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                        repeatMode !== 'off' ? 'th-accent-soft' : 'th-muted hover:bg-[var(--th-pill-hover)]'
                      }`}
                    >
                      <RepeatIcon className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onPointerDown={handleAutoPlayPointerDown}
                      onPointerUp={clearAutoPlayHoldTimer}
                      onPointerLeave={clearAutoPlayHoldTimer}
                      onPointerCancel={clearAutoPlayHoldTimer}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={handleAutoPlayClick}
                      aria-pressed={autoPlayNext}
                      aria-label={`${t.continuousPlayLabel} — ${t.continuousHoldHint}`}
                      title={`${t.continuousPlayLabel} — ${t.continuousHoldHint}`}
                      className={`relative h-10 min-w-[40px] flex-1 rounded-xl overflow-hidden flex items-center justify-center gap-0.5 cursor-pointer select-none transition-colors [-webkit-touch-callout:none] ${
                        playLimitRemaining !== null
                          ? 'bg-amber-400 text-black'
                          : autoPlayNext
                            ? 'th-accent-soft'
                            : 'th-muted hover:bg-[var(--th-pill-hover)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-y-0 left-0 bg-[var(--th-accent)]/25 transition-all ease-linear ${
                          isHoldingAutoPlay ? 'w-full duration-[2000ms]' : 'w-0 duration-100'
                        }`}
                      />
                      <Repeat className="relative z-10 w-4 h-4 shrink-0" />
                      {playLimitRemaining !== null && (
                        <span className="relative z-10 text-[10.5px] font-bold font-mono-ltr tabular-nums">
                          {playLimitRemaining}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={cycleAbLoop}
                      aria-pressed={loopA !== null}
                      aria-label={abLoopBadgeText}
                      title={abLoopBadgeText}
                      className={`h-10 min-w-[38px] flex-1 rounded-xl px-1 flex items-center justify-center text-[11px] font-bold font-mono-ltr cursor-pointer transition-colors ${
                        loopA !== null && loopB !== null
                          ? 'bg-amber-400 text-black'
                          : loopA !== null
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'th-muted hover:bg-[var(--th-pill-hover)]'
                      }`}
                    >
                      {loopA !== null && loopB === null ? 'A→?' : 'A-B'}
                    </button>

                    <button
                      type="button"
                      onClick={cycleAudioBoost}
                      aria-pressed={audioBoostPct > 100}
                      aria-label={t.playerAudioBoostLabel}
                      title={`${t.playerAudioBoostLabel} (${audioBoostPct}%)`}
                      className={`h-10 min-w-[38px] flex-1 rounded-xl px-1 flex items-center justify-center text-[10.5px] font-bold font-mono-ltr tabular-nums cursor-pointer transition-colors ${
                        audioBoostPct > 100
                          ? 'th-accent-soft'
                          : 'th-muted hover:bg-[var(--th-pill-hover)]'
                      }`}
                    >
                      {audioBoostPct > 100 ? `${audioBoostPct}%` : '100%'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFiltersMenuOpen((v) => !v);
                        setSleepMenuOpen(false);
                        setTimestampsOpen(false);
                      }}
                      aria-pressed={audioFilter !== 'off'}
                      aria-label={t.playerFiltersTitle}
                      title={`${t.playerFiltersTitle}: ${getFilterMeta(audioFilter).label}`}
                      className={`h-10 min-w-[40px] flex-1 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                        audioFilter !== 'off' || filtersMenuOpen
                          ? 'th-accent-soft'
                          : 'th-muted hover:bg-[var(--th-pill-hover)]'
                      }`}
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>

                    <div className="flex-1 flex justify-center">{renderSpeedMenu(true, false)}</div>

                    <button
                      type="button"
                      onClick={() => {
                        setSleepMenuOpen((v) => !v);
                        setFiltersMenuOpen(false);
                        setTimestampsOpen(false);
                      }}
                      aria-pressed={Boolean(sleepEndAt || sleepEndOfTrack)}
                      aria-label={t.playerSleepTimerLabel}
                      title={t.playerSleepTimerLabel}
                      className={`h-10 min-w-[40px] flex-1 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                        sleepEndAt || sleepEndOfTrack
                          ? 'th-accent-soft'
                          : 'th-muted hover:bg-[var(--th-pill-hover)]'
                      }`}
                    >
                      <Moon className="w-4 h-4" />
                    </button>

                    {onSaveTimestamps && (
                      <button
                        type="button"
                        onClick={() => {
                          setTimestampsOpen((v) => !v);
                          setSleepMenuOpen(false);
                        }}
                        aria-pressed={timestampsOpen}
                        aria-label={t.playerTimestampsTitle}
                        title={t.playerTimestampsTitle}
                        className={`h-10 min-w-[40px] flex-1 rounded-xl flex items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                          timestampsOpen || timestampsList.length > 0
                            ? 'th-accent-soft'
                            : 'th-muted hover:bg-[var(--th-pill-hover)]'
                        }`}
                      >
                        <BookmarkPlus className="w-4 h-4 shrink-0" />
                        {timestampsList.length > 0 && (
                          <span className="text-[10.5px] font-bold font-mono-ltr tabular-nums">
                            <WesternDigits text={timestampsList.length} />
                          </span>
                        )}
                      </button>
                    )}

                    {hasQueue && (
                      <button
                        type="button"
                        onClick={() => setQueueOpen((v) => !v)}
                        aria-pressed={queueOpen}
                        aria-label={t.queueTitle(queueIndex + 1, queue.length)}
                        title={t.queueTitle(queueIndex + 1, queue.length)}
                        className={`h-10 min-w-[40px] flex-1 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                          queueOpen ? 'th-cta' : 'th-muted hover:bg-[var(--th-pill-hover)]'
                        }`}
                      >
                        <ListVideo className="w-4 h-4" />
                      </button>
                    )}
                    {includeSeek && renderSeek10Btn(10, 'relative h-10 min-w-[40px] flex-1 rounded-xl th-muted hover:bg-[var(--th-pill-hover)] flex items-center justify-center cursor-pointer transition-colors')}
                  </div>
                );

                const renderArtworkBox = (sizeClass: string, radiusClass = 'rounded-[28px]', activeRing = true) => (
                  <div
                    className={`${sizeClass} ${radiusClass} overflow-hidden border border-[var(--th-border)] shadow-2xl flex items-center justify-center transition-all duration-300 ${
                      activeRing && isPlaying ? 'ring-4 ring-[var(--th-accent)]/20' : ''
                    } bg-[var(--th-surface-solid)] shrink-0`}
                  >
                    {link.img ? (
                      <img
                        src={link.img}
                        alt={link.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,var(--th-accent-soft)_0%,transparent_70%)]">
                        {isLocalAudio ? (
                          <Music2 className="w-16 h-16 th-accent-text opacity-90" />
                        ) : (
                          <Headphones className="w-16 h-16 th-accent-text opacity-90" />
                        )}
                      </div>
                    )}
                  </div>
                );

                const ambientBg = link.img && (
                  <img
                    src={link.img}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`absolute inset-x-0 top-0 w-full object-cover blur-3xl scale-110 pointer-events-none ${
                      skin === 'spotify' ? 'h-full opacity-25' : 'h-2/3 opacity-15'
                    }`}
                  />
                );

                /* Skin 2: Spotify / Stream */
                if (skin === 'spotify') {
                  return (
                    <div className="relative w-full h-full flex flex-col justify-between overflow-y-auto">
                      {ambientBg}
                      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-6 py-3">
                        {renderArtworkBox('w-60 h-60 sm:w-72 sm:h-72', 'rounded-xl', false)}
                      </div>
                      <div className="relative z-10 shrink-0 w-full max-w-md mx-auto px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
                        <div className="text-start">
                          <h3 className="text-[20px] sm:text-[22px] font-extrabold leading-snug line-clamp-2 [text-wrap:balance]">
                            {link.title}
                          </h3>
                          {renderAudioMetaLine('justify-start')}
                          {renderAudioNotices()}
                        </div>
                        {renderAudioSeekbar('slim')}
                        <div className="flex items-center justify-between" dir="ltr">
                          <button
                            type="button"
                            onClick={() => hasQueue && setShuffle((v) => !v)}
                            disabled={!hasQueue}
                            aria-pressed={shuffle}
                            aria-label={shuffle ? t.playerShuffleOn : t.playerShuffleOff}
                            className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-25 transition-colors ${
                              shuffle ? 'th-accent-text' : 'th-muted hover:bg-[var(--th-pill-hover)]'
                            }`}
                          >
                            <Shuffle className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="w-12 h-12 rounded-full th-icon-btn disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-6 h-6 fill-current" />
                          </button>
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="w-[68px] h-[68px] rounded-full th-cta shadow-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="w-12 h-12 rounded-full th-icon-btn disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-6 h-6 fill-current" />
                          </button>
                          <button
                            type="button"
                            onClick={cycleRepeatMode}
                            aria-pressed={repeatMode !== 'off'}
                            aria-label={repeatAriaLabel}
                            className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                              repeatMode !== 'off' ? 'th-accent-text' : 'th-muted hover:bg-[var(--th-pill-hover)]'
                            }`}
                          >
                            <RepeatIcon className="w-5 h-5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-1 pt-1" dir="ltr">
                          {renderSeek10Btn(-10, 'relative h-10 flex-1 rounded-xl th-pill flex items-center justify-center cursor-pointer')}
                          {renderSeek10Btn(10, 'relative h-10 flex-1 rounded-xl th-pill flex items-center justify-center cursor-pointer')}
                          <div className="flex-1 flex justify-center">{renderSpeedMenu(true, false)}</div>
                          <button
                            type="button"
                            onClick={() => {
                              setSleepMenuOpen((v) => !v);
                              setTimestampsOpen(false);
                            }}
                            aria-label={t.playerSleepTimerLabel}
                            className={`h-10 flex-1 rounded-xl flex items-center justify-center cursor-pointer ${
                              sleepEndAt || sleepEndOfTrack ? 'th-accent-soft' : 'th-pill'
                            }`}
                          >
                            <Moon className="w-4 h-4" />
                          </button>
                          {onSaveTimestamps && (
                            <button
                              type="button"
                              onClick={() => {
                                setTimestampsOpen((v) => !v);
                                setSleepMenuOpen(false);
                              }}
                              aria-label={t.playerTimestampsTitle}
                              className={`h-10 flex-1 rounded-xl flex items-center justify-center gap-0.5 cursor-pointer ${
                                timestampsOpen || timestampsList.length > 0 ? 'th-accent-soft' : 'th-pill'
                              }`}
                            >
                              <BookmarkPlus className="w-4 h-4" />
                            </button>
                          )}
                          {hasQueue && (
                            <button
                              type="button"
                              onClick={() => setQueueOpen((v) => !v)}
                              aria-label={t.queueTitle(queueIndex + 1, queue.length)}
                              className={`h-10 flex-1 rounded-xl flex items-center justify-center cursor-pointer ${
                                queueOpen ? 'th-cta' : 'th-pill'
                              }`}
                            >
                              <ListVideo className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }

                /* Skin 3: Apple Music / Glass Deck */
                if (skin === 'apple') {
                  return (
                    <div className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                      {ambientBg}
                      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center py-3">
                        <div className={`transition-transform duration-500 ease-out ${isPlaying ? 'scale-100' : 'scale-[0.88] opacity-90'}`}>
                          {renderArtworkBox('w-56 h-56 sm:w-64 sm:h-64', 'rounded-[24px]', false)}
                        </div>
                      </div>
                      <div className="relative z-10 shrink-0 w-full max-w-md rounded-[32px] bg-[var(--th-surface)]/90 backdrop-blur-xl border border-[var(--th-border)] shadow-2xl p-5 space-y-5">
                        <div className="text-center">
                          <h3 className="text-[18px] font-bold leading-snug line-clamp-2 [text-wrap:balance]">
                            {link.title}
                          </h3>
                          {renderAudioMetaLine('justify-center')}
                          {renderAudioNotices()}
                        </div>
                        {renderAudioSeekbar('capsule')}
                        <div className="flex items-center justify-around px-2" dir="ltr">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="w-12 h-12 rounded-full th-icon-btn disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-6 h-6 fill-current" />
                          </button>
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="w-[68px] h-[68px] rounded-full th-accent-soft flex items-center justify-center cursor-pointer active:scale-95 transition-transform shadow-sm"
                          >
                            {renderPlayIcon('w-8 h-8')}
                          </button>
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="w-12 h-12 rounded-full th-icon-btn disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-6 h-6 fill-current" />
                          </button>
                        </div>
                        {renderUtilityDock('pt-3 border-t border-[var(--th-border)] flex items-center justify-between gap-0.5', true)}
                      </div>
                    </div>
                  );
                }

                /* Skin 4: YouTube / Theater */
                if (skin === 'youtube') {
                  return (
                    <div className="relative w-full h-full flex flex-col justify-between overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                      <div className="flex-1 min-h-0 flex flex-col justify-center max-w-md w-full mx-auto gap-6">
                        <div className="flex items-center gap-4 rounded-2xl bg-[var(--th-surface)] border border-[var(--th-border)] p-3.5 shadow-sm">
                          {renderArtworkBox('w-20 h-20 sm:w-24 sm:h-24', 'rounded-xl', false)}
                          <div className="flex-1 min-w-0 text-start">
                            <h3 className="text-[16px] sm:text-[18px] font-bold leading-snug line-clamp-2">
                              {link.title}
                            </h3>
                            {renderAudioMetaLine('justify-start')}
                          </div>
                        </div>
                        <div className="text-center">{renderAudioNotices()}</div>
                      </div>
                      <div className="shrink-0 w-full max-w-md mx-auto space-y-5">
                        {renderAudioSeekbar('flat')}
                        <div className="flex items-center justify-center gap-2.5" dir="ltr">
                          {hasQueue && (
                            <button
                              type="button"
                              disabled={!canGoPrev}
                              onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                              aria-label={t.prevTrackLabel}
                              className="w-11 h-11 rounded-2xl th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                            >
                              <SkipBack className="w-5 h-5" />
                            </button>
                          )}
                          {renderSeek10Btn(-10, 'relative w-12 h-12 rounded-2xl th-pill flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="h-14 px-8 rounded-2xl th-cta shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          {renderSeek10Btn(10, 'relative w-12 h-12 rounded-2xl th-pill flex items-center justify-center cursor-pointer')}
                          {hasQueue && (
                            <button
                              type="button"
                              disabled={!canGoNext}
                              onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                              aria-label={t.nextTrackLabel}
                              className="w-11 h-11 rounded-2xl th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                            >
                              <SkipForward className="w-5 h-5" />
                            </button>
                          )}
                        </div>
                        {renderUtilityDock('flex items-center justify-between gap-1 pt-2 border-t border-[var(--th-border)]')}
                      </div>
                    </div>
                  );
                }

                /* Skin 5: Vinyl / Turntable Studio */
                if (skin === 'vinyl') {
                  return (
                    <div className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                      {ambientBg}
                      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center py-4 text-center">
                        <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
                          <div
                            className={`w-full h-full rounded-full shadow-2xl border-4 border-neutral-800 flex items-center justify-center bg-[repeating-radial-gradient(circle,#141417_0px,#141417_3px,#27272d_4px,#111114_6px)] ${
                              isPlaying ? 'animate-[spin_18s_linear_infinite] motion-reduce:animate-none' : ''
                            }`}
                          >
                            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-[3px] border-white/80 bg-[var(--th-surface-solid)] shadow-inner flex items-center justify-center relative">
                              {link.img ? (
                                <img
                                  src={link.img}
                                  alt={link.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center th-accent-soft">
                                  <Music2 className="w-8 h-8 th-accent-text" />
                                </div>
                              )}
                              <span
                                aria-hidden="true"
                                className="absolute w-4 h-4 rounded-full bg-neutral-900 border-2 border-white/90"
                              />
                            </div>
                          </div>
                        </div>
                        <h3 className="text-[18px] sm:text-[20px] font-bold leading-snug line-clamp-2 max-w-sm mt-5 [text-wrap:balance]">
                          {link.title}
                        </h3>
                        {renderAudioMetaLine('justify-center')}
                        {renderAudioNotices()}
                      </div>
                      <div className="relative z-10 shrink-0 w-full max-w-md rounded-3xl bg-[var(--th-surface)] border border-[var(--th-border)] shadow-xl p-4 space-y-4">
                        {renderAudioSeekbar('modern')}
                        <div className="flex items-center justify-between px-1" dir="ltr">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="w-11 h-11 rounded-2xl th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-5 h-5" />
                          </button>
                          {renderSeek10Btn(-10, 'relative w-11 h-11 rounded-2xl th-pill flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="w-[62px] h-[62px] rounded-2xl th-cta shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          {renderSeek10Btn(10, 'relative w-11 h-11 rounded-2xl th-pill flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="w-11 h-11 rounded-2xl th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-5 h-5" />
                          </button>
                        </div>
                        {renderUtilityDock('flex items-center justify-between gap-0.5 pt-2 border-t border-[var(--th-border)]')}
                      </div>
                    </div>
                  );
                }

                /* Skin 6: Compact / Pocket VLC */
                if (skin === 'compact') {
                  return (
                    <div className="relative w-full h-full flex flex-col justify-between overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-4 max-w-md w-full mx-auto py-3">
                        <div className="w-full rounded-2xl bg-[var(--th-surface)] border border-[var(--th-border)] p-3.5 flex items-center gap-3.5 shadow-sm">
                          {renderArtworkBox('w-16 h-16', 'rounded-xl', false)}
                          <div className="flex-1 min-w-0 text-start">
                            <h3 className="text-[15.5px] font-bold leading-snug line-clamp-2">
                              {link.title}
                            </h3>
                            {renderAudioMetaLine('justify-start')}
                          </div>
                        </div>
                        {renderAudioNotices()}

                        {/* Quick-access labeled tool grid */}
                        <div className="w-full grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={cycleRepeatMode}
                            aria-pressed={repeatMode !== 'off'}
                            className={`min-h-[54px] rounded-xl px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                              repeatMode !== 'off' ? 'th-accent-soft' : 'th-pill'
                            }`}
                          >
                            <RepeatIcon className="w-4 h-4" />
                            <span className="truncate max-w-full">{repeatAriaLabel}</span>
                          </button>

                          <button
                            type="button"
                            onPointerDown={handleAutoPlayPointerDown}
                            onPointerUp={clearAutoPlayHoldTimer}
                            onPointerLeave={clearAutoPlayHoldTimer}
                            onPointerCancel={clearAutoPlayHoldTimer}
                            onContextMenu={(e) => e.preventDefault()}
                            onClick={handleAutoPlayClick}
                            className={`relative overflow-hidden min-h-[54px] rounded-xl px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                              playLimitRemaining !== null
                                ? 'bg-amber-400 text-black'
                                : autoPlayNext
                                  ? 'th-accent-soft'
                                  : 'th-pill'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-y-0 left-0 bg-[var(--th-accent)]/25 transition-all ease-linear ${
                                isHoldingAutoPlay ? 'w-full duration-[2000ms]' : 'w-0 duration-100'
                              }`}
                            />
                            <Repeat className="relative z-10 w-4 h-4" />
                            <span className="relative z-10 truncate max-w-full tabular-nums">
                              {playLimitRemaining !== null
                                ? t.playLimitRemainingBadge(playLimitRemaining)
                                : t.continuousPlayLabel}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSleepMenuOpen((v) => !v);
                              setTimestampsOpen(false);
                            }}
                            className={`min-h-[54px] rounded-xl px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                              sleepEndAt || sleepEndOfTrack ? 'th-accent-soft' : 'th-pill'
                            }`}
                          >
                            <Moon className="w-4 h-4" />
                            <span className="truncate max-w-full">{t.playerSleepTimerLabel}</span>
                          </button>

                          <div className="min-h-[54px] rounded-xl th-pill flex items-center justify-center">
                            {renderSpeedMenu(true, false)}
                          </div>

                          {onSaveTimestamps && (
                            <button
                              type="button"
                              onClick={() => {
                                setTimestampsOpen((v) => !v);
                                setSleepMenuOpen(false);
                              }}
                              className={`min-h-[54px] rounded-xl px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                                timestampsOpen || timestampsList.length > 0 ? 'th-accent-soft' : 'th-pill'
                              }`}
                            >
                              <BookmarkPlus className="w-4 h-4" />
                              <span className="truncate max-w-full">{t.playerTimestampsTitle}</span>
                            </button>
                          )}

                          {hasQueue && (
                            <button
                              type="button"
                              onClick={() => setShuffle((v) => !v)}
                              className={`min-h-[54px] rounded-xl px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                                shuffle ? 'th-accent-soft' : 'th-pill'
                              }`}
                            >
                              <Shuffle className="w-4 h-4" />
                              <span className="truncate max-w-full">
                                {shuffle ? t.playerShuffleOn : t.playerShuffleOff}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 w-full max-w-md mx-auto space-y-4">
                        {renderAudioSeekbar('modern')}
                        <div className="flex items-center justify-between gap-2" dir="ltr">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="h-12 w-12 rounded-xl th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-5 h-5" />
                          </button>
                          {renderSeek10Btn(-10, 'relative h-12 flex-1 rounded-xl th-pill flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="h-14 w-20 rounded-2xl th-cta shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          {renderSeek10Btn(10, 'relative h-12 flex-1 rounded-xl th-pill flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="h-12 w-12 rounded-xl th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                /* Skin 7: Retro Cassette Tape Deck */
                if (skin === 'cassette') {
                  return (
                    <div className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-gradient-to-b from-stone-950 via-amber-950/90 to-stone-950 text-amber-50">
                      <div className="flex-1 min-h-0 w-full max-w-md flex flex-col items-center justify-center gap-5 py-4">
                        <div className="w-full rounded-3xl bg-gradient-to-br from-stone-900 to-stone-800 border-2 border-amber-500/40 p-4 shadow-2xl space-y-3">
                          <div className="rounded-2xl bg-amber-100 text-stone-900 px-3.5 py-2.5 flex items-center gap-3 shadow-inner">
                            {renderArtworkBox('w-12 h-12', 'rounded-lg', false)}
                            <div className="min-w-0 flex-1 text-start">
                              <h3 className="text-[14.5px] font-extrabold leading-snug line-clamp-1">
                                {link.title}
                              </h3>
                              <p className="text-[11px] font-mono-ltr text-stone-600 truncate">
                                {isLocalAudio ? formatBadge : 'TAPE'} · {formatTime(currentTime)} / {formatTime(duration)}
                              </p>
                            </div>
                          </div>
                          {/* Dual spinning tape reels */}
                          <div className="rounded-2xl bg-stone-950/90 border border-amber-500/25 px-5 py-4 flex items-center justify-between gap-3">
                            <span
                              className={`w-14 h-14 rounded-full border-4 border-amber-200/80 bg-stone-900 flex items-center justify-center ${
                                isPlaying ? 'animate-spin' : ''
                              }`}
                              style={{ animationDuration: '3.2s' }}
                            >
                              <span className="w-4 h-4 rounded-full bg-amber-500/80" />
                            </span>
                            <div className="flex-1 h-8 rounded-lg bg-stone-800/90 border border-white/10 overflow-hidden relative flex items-center px-1">
                              <div
                                className="h-2 rounded-full bg-amber-400/90 transition-all"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                            <span
                              className={`w-14 h-14 rounded-full border-4 border-amber-200/80 bg-stone-900 flex items-center justify-center ${
                                isPlaying ? 'animate-spin' : ''
                              }`}
                              style={{ animationDuration: '3.2s' }}
                            >
                              <span className="w-4 h-4 rounded-full bg-amber-500/80" />
                            </span>
                          </div>
                          {renderAudioNotices()}
                        </div>
                      </div>
                      <div className="shrink-0 w-full max-w-md space-y-4">
                        {renderAudioSeekbar('flat')}
                        <div className="flex items-center justify-between gap-2" dir="ltr">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="h-12 w-12 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-100 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-5 h-5" />
                          </button>
                          {renderSeek10Btn(-10, 'relative h-12 px-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-100 flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="h-14 w-20 rounded-2xl bg-amber-400 text-stone-950 shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          {renderSeek10Btn(10, 'relative h-12 px-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-100 flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="h-12 w-12 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-100 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-5 h-5" />
                          </button>
                        </div>
                        {renderUtilityDock(
                          'rounded-2xl bg-stone-900/80 border border-amber-500/25 px-1.5 py-1 flex items-center justify-between gap-0.5 text-amber-100'
                        )}
                      </div>
                    </div>
                  );
                }

                /* Skin 8: OLED Cinema Stage */
                if (skin === 'cinema') {
                  return (
                    <div className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-black text-white">
                      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-6 text-center py-4">
                        <div className="p-2 rounded-full border border-amber-400/35 shadow-[0_0_45px_rgba(251,191,36,0.2)]">
                          {renderArtworkBox('w-52 h-52 sm:w-60 sm:h-60', 'rounded-full', false)}
                        </div>
                        <div className="space-y-1 max-w-sm">
                          <h3 className="text-[19px] font-bold leading-snug line-clamp-2 text-white">
                            {link.title}
                          </h3>
                          {renderAudioMetaLine('justify-center')}
                          {renderAudioNotices()}
                        </div>
                      </div>
                      <div className="shrink-0 w-full max-w-md space-y-5">
                        {renderAudioSeekbar('slim')}
                        <div className="flex items-center justify-between px-1" dir="ltr">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="w-11 h-11 rounded-full bg-white/10 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-5 h-5" />
                          </button>
                          {renderSeek10Btn(-10, 'relative w-11 h-11 rounded-full bg-white/10 flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="w-[70px] h-[70px] rounded-full bg-amber-400 text-black shadow-[0_0_28px_rgba(251,191,36,0.45)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          {renderSeek10Btn(10, 'relative w-11 h-11 rounded-full bg-white/10 flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="w-11 h-11 rounded-full bg-white/10 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-5 h-5" />
                          </button>
                        </div>
                        {renderUtilityDock(
                          'rounded-2xl bg-white/[0.06] border border-white/10 px-1.5 py-1 flex items-center justify-between gap-0.5'
                        )}
                      </div>
                    </div>
                  );
                }

                /* Skin 9: Neon Waveform Visualizer */
                if (skin === 'wave') {
                  const bars = [35, 68, 52, 92, 60, 84, 44, 96, 58, 78, 46, 70, 38, 86, 55, 64];
                  return (
                    <div className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-gradient-to-br from-slate-950 via-cyan-950/90 to-emerald-950 text-white">
                      <div className="flex-1 min-h-0 w-full max-w-md flex flex-col items-center justify-center gap-5 text-center py-4">
                        <div className="ring-2 ring-cyan-400/40 rounded-3xl p-1 shadow-[0_0_32px_rgba(34,211,238,0.22)]">
                          {renderArtworkBox('w-40 h-40 sm:w-48 sm:h-48', 'rounded-[22px]', false)}
                        </div>
                        <h3 className="text-[18px] font-bold leading-snug line-clamp-2 max-w-sm">
                          {link.title}
                        </h3>
                        {renderAudioMetaLine('justify-center')}
                        {/* Animated equalizer wave */}
                        <div
                          aria-hidden="true"
                          className="w-full max-w-xs h-12 flex items-end justify-center gap-1.5"
                          dir="ltr"
                        >
                          {bars.map((pct, i) => {
                            const activeBar = (i / bars.length) * 100 <= progressPct;
                            return (
                              <span
                                key={i}
                                className={`flex-1 rounded-full transition-all duration-300 ${
                                  activeBar
                                    ? 'bg-gradient-to-t from-cyan-400 to-emerald-300 shadow-[0_0_8px_rgba(34,211,238,0.5)]'
                                    : 'bg-white/15'
                                } ${isPlaying ? 'animate-pulse' : ''}`}
                                style={{
                                  height: `${isPlaying ? pct : Math.max(20, Math.round(pct * 0.4))}%`,
                                  animationDelay: `${(i % 6) * 110}ms`,
                                }}
                              />
                            );
                          })}
                        </div>
                        {renderAudioNotices()}
                      </div>
                      <div className="shrink-0 w-full max-w-md space-y-4">
                        {renderAudioSeekbar('capsule')}
                        <div className="flex items-center justify-between px-1" dir="ltr">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="w-11 h-11 rounded-full bg-white/10 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-5 h-5" />
                          </button>
                          {renderSeek10Btn(-10, 'relative w-11 h-11 rounded-full bg-white/10 flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="w-[68px] h-[68px] rounded-full bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 shadow-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          {renderSeek10Btn(10, 'relative w-11 h-11 rounded-full bg-white/10 flex items-center justify-center cursor-pointer')}
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="w-11 h-11 rounded-full bg-white/10 disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-5 h-5" />
                          </button>
                        </div>
                        {renderUtilityDock(
                          'rounded-2xl bg-slate-900/65 backdrop-blur-md border border-cyan-400/20 px-1.5 py-1 flex items-center justify-between gap-0.5'
                        )}
                      </div>
                    </div>
                  );
                }

                /* Skin 10: Polaroid Editorial Card */
                if (skin === 'polaroid') {
                  return (
                    <div className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                      {ambientBg}
                      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center py-4">
                        <div className="bg-white text-neutral-900 rounded-md p-3.5 pb-6 shadow-2xl border border-neutral-200 max-w-[290px] w-full -rotate-1 transition-transform duration-300">
                          {renderArtworkBox('w-full aspect-square', 'rounded-sm', false)}
                          <h3 className="text-[16px] font-bold leading-snug line-clamp-2 mt-3.5 text-center">
                            {link.title}
                          </h3>
                          <p className="text-[11px] font-mono-ltr text-neutral-500 text-center mt-1 tabular-nums">
                            {formatTime(currentTime)} / {formatTime(duration)}
                          </p>
                        </div>
                        {renderAudioNotices()}
                      </div>
                      <div className="relative z-10 shrink-0 w-full max-w-md space-y-4">
                        {renderAudioSeekbar('modern')}
                        <div className="flex items-center justify-between px-1" dir="ltr">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                            aria-label={t.prevTrackLabel}
                            className="w-11 h-11 rounded-full th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipBack className="w-5 h-5" />
                          </button>
                          {renderSeek10Btn(-10)}
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="w-[66px] h-[66px] rounded-full th-cta shadow-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {renderPlayIcon('w-7 h-7')}
                          </button>
                          {renderSeek10Btn(10)}
                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                            aria-label={t.nextTrackLabel}
                            className="w-11 h-11 rounded-full th-pill disabled:opacity-25 flex items-center justify-center cursor-pointer"
                          >
                            <SkipForward className="w-5 h-5" />
                          </button>
                        </div>
                        {renderUtilityDock(
                          'rounded-full bg-[var(--th-surface)] border border-[var(--th-border)] px-2 py-1 flex items-center justify-between gap-0.5 shadow-md'
                        )}
                      </div>
                    </div>
                  );
                }

                /* Skin 1: Modern (Default — the new balanced layout) */
                return (
                  <div className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto">
                    {ambientBg}
                    <div className="relative z-10 flex-1 min-h-0 w-full flex flex-col items-center justify-center px-6 py-4 text-center">
                      <div
                        className={`transition-transform duration-300 ${
                          isPlaying ? 'scale-100' : 'scale-[0.97]'
                        }`}
                      >
                        {renderArtworkBox('w-52 h-52 sm:w-64 sm:h-64', 'rounded-[28px]', true)}
                      </div>
                      <h3 className="text-[18px] sm:text-[21px] font-bold leading-snug line-clamp-2 max-w-sm mt-6 [text-wrap:balance]">
                        {link.title}
                      </h3>
                      {renderAudioMetaLine('justify-center')}
                      {renderAudioNotices()}
                    </div>
                    <div className="relative z-10 shrink-0 w-full max-w-md mx-auto px-5 sm:px-6 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
                      {renderAudioSeekbar('modern')}
                      <div className="flex items-center justify-between px-1" dir="ltr">
                        <button
                          type="button"
                          disabled={!canGoPrev}
                          onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                          aria-label={t.prevTrackLabel}
                          className="w-11 h-11 rounded-full th-icon-btn disabled:opacity-25 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          <SkipBack className="w-5 h-5" />
                        </button>
                        {renderSeek10Btn(-10)}
                        <button
                          type="button"
                          onClick={togglePlay}
                          aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                          className="w-[68px] h-[68px] rounded-full th-cta shadow-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                        >
                          {renderPlayIcon('w-7 h-7')}
                        </button>
                        {renderSeek10Btn(10)}
                        <button
                          type="button"
                          disabled={!canGoNext}
                          onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                          aria-label={t.nextTrackLabel}
                          className="w-11 h-11 rounded-full th-icon-btn disabled:opacity-25 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          <SkipForward className="w-5 h-5" />
                        </button>
                      </div>
                      {renderUtilityDock(
                        'rounded-2xl bg-[var(--th-surface)] border border-[var(--th-border)] px-1.5 py-1 flex items-center justify-between gap-0.5 shadow-sm'
                      )}
                    </div>
                  </div>
                );
              })() : (
                /* VIDEO MODE: Cinema canvas with clean VLC/YouTube controls & ZERO duplicated buttons */
                <>
                  {isBuffering && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
                      <Loader2 className="w-10 h-10 animate-spin text-white" />
                    </div>
                  )}

                  {resumedBannerSec !== null && !stoppedByLimitNotice && (
                    <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-white text-[12px] font-medium flex items-center gap-2 shadow-lg">
                      <span className="tabular-nums">
                        <WesternDigits text={t.resumedFromLabel(formatTime(resumedBannerSec))} />
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (videoRef.current) videoRef.current.currentTime = 0;
                          setCurrentTime(0);
                          setResumedBannerSec(null);
                        }}
                        className="font-bold underline cursor-pointer text-white"
                      >
                        {t.restartFromStartBtn}
                      </button>
                    </div>
                  )}

                  {stoppedByLimitNotice && (
                    <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-amber-500/90 text-black text-[12px] font-bold flex items-center gap-2 shadow-lg max-w-[92%]">
                      <span className="truncate">{t.playLimitStoppedNotice}</span>
                      <button
                        type="button"
                        onClick={() => setStoppedByLimitNotice(false)}
                        aria-label={t.close}
                        className="w-5 h-5 rounded-full bg-black/15 hover:bg-black/25 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Center Transport Cluster (hidden in compact VLC skin where transport sits in the single bottom bar) */}
                  {!isNativePipActive && skin !== 'compact' && (
                    <div
                      dir="ltr"
                      className={`absolute inset-0 flex items-center justify-center gap-3.5 sm:gap-6 transition-all duration-300 ease-out pointer-events-none ${
                        videoChromeVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
                      }`}
                    >
                      {hasQueue && (
                        <button
                          type="button"
                          disabled={!canGoPrev}
                          onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                          aria-label={t.prevTrackLabel}
                          className={`pointer-events-auto w-11 h-11 ${skin === 'vinyl' ? 'rounded-2xl' : 'rounded-full'} bg-black/50 hover:bg-black/75 disabled:opacity-30 backdrop-blur-sm border border-white/15 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors`}
                        >
                          <SkipBack className="w-5 h-5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => seekBy(-skipSeconds)}
                        aria-label={t.videoBackSeconds(skipSeconds)}
                        className={`pointer-events-auto relative w-12 h-12 ${skin === 'vinyl' ? 'rounded-2xl' : 'rounded-full'} bg-black/50 hover:bg-black/75 backdrop-blur-sm border border-white/15 flex items-center justify-center cursor-pointer transition-colors`}
                      >
                        <RotateCcw className="w-6 h-6 stroke-[1.75]" />
                        <span className="absolute text-[8px] font-bold font-mono-ltr leading-none pt-[2px] pointer-events-none">
                          {skipSeconds}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={togglePlay}
                        aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                        className={`pointer-events-auto w-[68px] h-[68px] ${
                          skin === 'vinyl' || skin === 'youtube' ? 'rounded-2xl' : 'rounded-full'
                        } th-cta ring-1 ring-white/25 shadow-2xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform`}
                      >
                        {isBuffering ? (
                          <Loader2 className="w-7 h-7 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-7 h-7 fill-current" />
                        ) : (
                          <Play className="w-7 h-7 fill-current ms-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => seekBy(skipSeconds)}
                        aria-label={t.videoForwardSeconds(skipSeconds)}
                        className={`pointer-events-auto relative w-12 h-12 ${skin === 'vinyl' ? 'rounded-2xl' : 'rounded-full'} bg-black/50 hover:bg-black/75 backdrop-blur-sm border border-white/15 flex items-center justify-center cursor-pointer transition-colors`}
                      >
                        <RotateCw className="w-6 h-6 stroke-[1.75]" />
                        <span className="absolute text-[8px] font-bold font-mono-ltr leading-none pt-[2px] pointer-events-none">
                          {skipSeconds}
                        </span>
                      </button>

                      {hasQueue && (
                        <button
                          type="button"
                          disabled={!canGoNext}
                          onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                          aria-label={t.nextTrackLabel}
                          className={`pointer-events-auto w-11 h-11 ${skin === 'vinyl' ? 'rounded-2xl' : 'rounded-full'} bg-black/50 hover:bg-black/75 disabled:opacity-30 backdrop-blur-sm border border-white/15 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors`}
                        >
                          <SkipForward className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Ambient bottom progress hairline when controls auto-hide */}
                  {!isNativePipActive && !videoChromeVisible && duration > 0 && (
                    <div
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-0 h-[2.5px] bg-white/15 pointer-events-none"
                    >
                      <div
                        className="h-full transition-[width] duration-200 ease-linear"
                        style={{
                          width: `${progressPct}%`,
                          background: 'var(--th-accent)',
                        }}
                      />
                    </div>
                  )}

                  {/* Bottom Scrim / Floating Deck tailored per skin */}
                  {!isNativePipActive && (
                    <div
                      className={`absolute transition-all duration-300 ease-out ${
                        videoChromeVisible
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2 pointer-events-none'
                      } ${
                        skin === 'apple'
                          ? 'bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-3 max-w-lg mx-auto rounded-3xl bg-black/60 backdrop-blur-xl border border-white/15 px-4 py-3 shadow-2xl'
                          : skin === 'vinyl'
                            ? 'bottom-[max(0.875rem,env(safe-area-inset-bottom))] inset-x-3 max-w-xl mx-auto rounded-2xl bg-black/80 backdrop-blur-md border border-white/15 px-3.5 py-2.5 shadow-2xl'
                            : skin === 'compact'
                              ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-3 max-w-xl mx-auto rounded-2xl bg-black/78 backdrop-blur-md border border-white/15 px-3 py-2.5 shadow-2xl'
                              : skin === 'cassette'
                                ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-3 max-w-xl mx-auto rounded-2xl bg-stone-950/90 backdrop-blur-md border border-amber-500/40 px-3.5 py-2.5 shadow-2xl'
                                : skin === 'cinema'
                                  ? 'bottom-0 inset-x-0 px-3.5 sm:px-5 pt-10 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black via-black/85 to-transparent'
                                  : skin === 'wave'
                                    ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-3 max-w-xl mx-auto rounded-2xl bg-slate-950/85 backdrop-blur-xl border border-cyan-400/30 px-3.5 py-2.5 shadow-2xl'
                                    : skin === 'polaroid'
                                      ? 'bottom-[max(0.875rem,env(safe-area-inset-bottom))] inset-x-3 max-w-lg mx-auto rounded-xl bg-black/75 backdrop-blur-lg border-2 border-white/60 px-3.5 py-2.5 shadow-2xl'
                                      : skin === 'youtube'
                                        ? 'bottom-0 inset-x-0 px-3.5 sm:px-5 pt-10 pb-[max(0.25rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/95 via-black/65 to-transparent'
                                        : 'bottom-0 inset-x-0 px-3.5 sm:px-5 pt-10 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/95 via-black/65 to-transparent'
                      }`}
                    >
                      {/* Time Row */}
                      <div className="flex items-center justify-between text-[11.5px] font-mono-ltr tabular-nums text-white/85 mb-0.5" dir="ltr">
                        <span>{formatTime(currentTime)}</span>
                        <div className="flex items-center gap-2 text-[11px] font-medium">
                          {playLimitRemaining !== null && (
                            <span className="text-amber-300 font-semibold">
                              <WesternDigits text={t.playLimitRemainingBadge(playLimitRemaining)} />
                            </span>
                          )}
                          {(sleepRemainingSec !== null || sleepEndOfTrack) && (
                            <span className="text-white/80 inline-flex items-center gap-1">
                              <Moon className="w-3 h-3 shrink-0" />
                              <WesternDigits
                                text={
                                  sleepRemainingSec !== null
                                    ? formatTime(sleepRemainingSec)
                                    : t.playerSleepTimerEndOfTrack
                                }
                              />
                            </span>
                          )}
                        </div>
                        <span>{formatTime(duration)}</span>
                      </div>

                      {/* Precision Seekbar (shaped per skin) */}
                      <div
                        className={`relative h-7 flex items-center mb-1 ${
                          skin === 'youtube' ? '-mx-3.5 sm:-mx-5' : ''
                        }`}
                        dir="ltr"
                      >
                        <div
                          className={`absolute inset-x-0 bg-white/25 overflow-hidden ${
                            skin === 'spotify'
                              ? 'h-[3px] rounded-full'
                              : skin === 'apple'
                                ? 'h-2 rounded-full'
                                : skin === 'youtube'
                                  ? 'h-1 rounded-none'
                                  : 'h-1.5 rounded-full'
                          }`}
                        >
                          <div
                            className="h-full bg-white/45 transition-all"
                            style={{ width: `${bufferedPct}%` }}
                          />
                        </div>
                        <div
                          className={`absolute left-0 bg-[var(--th-accent)] pointer-events-none ${
                            skin === 'spotify'
                              ? 'h-[3px] rounded-full'
                              : skin === 'apple'
                                ? 'h-2 rounded-full'
                                : skin === 'youtube'
                                  ? 'h-1 rounded-none'
                                  : 'h-1.5 rounded-full'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                        {loopA !== null && duration > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute h-2.5 bg-amber-400/55 border-x-2 border-amber-400 pointer-events-none rounded-sm"
                            style={{
                              left: `${Math.min(100, (loopA / duration) * 100)}%`,
                              width:
                                loopB !== null
                                  ? `${Math.max(1, ((loopB - loopA) / duration) * 100)}%`
                                  : '2px',
                            }}
                          />
                        )}
                        {skin !== 'apple' && (
                          <span
                            aria-hidden="true"
                            className="absolute w-3.5 h-3.5 -ml-[7px] rounded-full bg-[var(--th-accent)] ring-2 ring-white shadow-md pointer-events-none"
                            style={{ left: `${progressPct}%` }}
                          />
                        )}
                        <input
                          type="range"
                          min={0}
                          max={duration || 100}
                          step={0.1}
                          value={Math.min(currentTime, duration || 100)}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setCurrentTime(next);
                            if (videoRef.current) videoRef.current.currentTime = next;
                          }}
                          aria-label="Seek"
                          className="relative w-full h-7 opacity-0 cursor-pointer z-10"
                        />
                      </div>

                      {/* Integrated inline transport row ONLY for Compact VLC skin */}
                      {skin === 'compact' && (
                        <div className="flex items-center justify-center gap-2 mb-1.5 pb-1.5 border-b border-white/10" dir="ltr">
                          {hasQueue && (
                            <button
                              type="button"
                              disabled={!canGoPrev}
                              onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1])}
                              aria-label={t.prevTrackLabel}
                              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            >
                              <SkipBack className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => seekBy(-skipSeconds)}
                            aria-label={t.videoBackSeconds(skipSeconds)}
                            className="relative w-10 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                          >
                            <RotateCcw className="w-5 h-5 stroke-[1.75]" />
                            <span className="absolute text-[7px] font-bold font-mono-ltr pt-[1px]">
                              {skipSeconds}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
                            className="h-10 px-6 rounded-xl th-cta flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                          >
                            {isBuffering ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : isPlaying ? (
                              <Pause className="w-5 h-5 fill-current" />
                            ) : (
                              <Play className="w-5 h-5 fill-current ms-0.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => seekBy(skipSeconds)}
                            aria-label={t.videoForwardSeconds(skipSeconds)}
                            className="relative w-10 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                          >
                            <RotateCw className="w-5 h-5 stroke-[1.75]" />
                            <span className="absolute text-[7px] font-bold font-mono-ltr pt-[1px]">
                              {skipSeconds}
                            </span>
                          </button>
                          {hasQueue && (
                            <button
                              type="button"
                              disabled={!canGoNext}
                              onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1])}
                              aria-label={t.nextTrackLabel}
                              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            >
                              <SkipForward className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Single Clean Utility Strip */}
                      <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar" dir="ltr">
                        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => setIsMuted((m) => !m)}
                            aria-label={isMuted ? t.videoUnmuteLabel : t.videoMuteLabel}
                            className="w-10 h-10 rounded-xl hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            {isMuted || volume === 0 ? (
                              <VolumeX className="w-4 h-4" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                          </button>

                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={isMuted ? 0 : volume}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setVolume(val);
                              setIsMuted(val === 0);
                            }}
                            aria-label="Volume"
                            className="w-16 hidden sm:block accent-[var(--th-accent)] cursor-pointer me-1"
                          />

                          {hasQueue && (
                            <button
                              type="button"
                              onClick={() => setShuffle((v) => !v)}
                              aria-pressed={shuffle}
                              aria-label={shuffle ? t.playerShuffleOn : t.playerShuffleOff}
                              title={shuffle ? t.playerShuffleOn : t.playerShuffleOff}
                              className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                                shuffle ? 'th-cta' : 'hover:bg-white/15 text-white/85'
                              }`}
                            >
                              <Shuffle className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={cycleRepeatMode}
                            aria-pressed={repeatMode !== 'off'}
                            aria-label={repeatAriaLabel}
                            title={repeatAriaLabel}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                              repeatMode !== 'off' ? 'th-cta' : 'hover:bg-white/15 text-white/85'
                            }`}
                          >
                            <RepeatIcon className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onPointerDown={handleAutoPlayPointerDown}
                            onPointerUp={clearAutoPlayHoldTimer}
                            onPointerLeave={clearAutoPlayHoldTimer}
                            onPointerCancel={clearAutoPlayHoldTimer}
                            onContextMenu={(e) => e.preventDefault()}
                            onClick={handleAutoPlayClick}
                            aria-pressed={autoPlayNext}
                            aria-label={`${t.continuousPlayLabel} — ${t.continuousHoldHint}`}
                            title={`${t.continuousPlayLabel} — ${t.continuousHoldHint}`}
                            className={`relative h-10 min-w-[40px] px-2 rounded-xl overflow-hidden flex items-center justify-center gap-0.5 cursor-pointer select-none transition-colors [-webkit-touch-callout:none] ${
                              playLimitRemaining !== null
                                ? 'bg-amber-400 text-black'
                                : autoPlayNext
                                  ? 'th-cta'
                                  : 'hover:bg-white/15 text-white/85'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-y-0 left-0 bg-white/35 transition-all ease-linear ${
                                isHoldingAutoPlay ? 'w-full duration-[2000ms]' : 'w-0 duration-100'
                              }`}
                            />
                            <Repeat className="relative z-10 w-4 h-4 shrink-0" />
                            {playLimitRemaining !== null && (
                              <span className="relative z-10 text-[10.5px] font-bold font-mono-ltr tabular-nums">
                                {playLimitRemaining}
                              </span>
                            )}
                          </button>
                        </div>

                        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSleepMenuOpen((v) => !v);
                              setTimestampsOpen(false);
                            }}
                            aria-pressed={Boolean(sleepEndAt || sleepEndOfTrack)}
                            aria-label={t.playerSleepTimerLabel}
                            title={t.playerSleepTimerLabel}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                              sleepEndAt || sleepEndOfTrack
                                ? 'th-cta'
                                : 'hover:bg-white/15 text-white/90'
                            }`}
                          >
                            <Moon className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={cycleAbLoop}
                            aria-pressed={loopA !== null}
                            aria-label={abLoopBadgeText}
                            title={abLoopBadgeText}
                            className={`h-10 min-w-[36px] px-1.5 rounded-xl flex items-center justify-center text-[11px] font-bold font-mono-ltr cursor-pointer transition-colors ${
                              loopA !== null && loopB !== null
                                ? 'bg-amber-400 text-black'
                                : loopA !== null
                                  ? 'bg-amber-500/30 text-amber-300'
                                  : 'hover:bg-white/15 text-white/90'
                            }`}
                          >
                            {loopA !== null && loopB === null ? 'A?' : 'A-B'}
                          </button>

                          <button
                            type="button"
                            onClick={cycleAudioBoost}
                            aria-pressed={audioBoostPct > 100}
                            aria-label={t.playerAudioBoostLabel}
                            title={`${t.playerAudioBoostLabel} (${audioBoostPct}%)`}
                            className={`h-10 min-w-[36px] px-1.5 rounded-xl flex items-center justify-center text-[10.5px] font-bold font-mono-ltr tabular-nums cursor-pointer transition-colors shrink-0 ${
                              audioBoostPct > 100
                                ? 'bg-amber-400 text-black'
                                : 'hover:bg-white/15 text-white/90'
                            }`}
                          >
                            {audioBoostPct}%
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setFiltersMenuOpen((v) => !v);
                              setSleepMenuOpen(false);
                              setTimestampsOpen(false);
                              setSpeedMenuOpen(false);
                            }}
                            aria-pressed={audioFilter !== 'off'}
                            aria-label={t.playerFiltersTitle}
                            title={`${t.playerFiltersTitle}: ${getFilterMeta(audioFilter).label}`}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                              audioFilter !== 'off' || filtersMenuOpen
                                ? 'bg-sky-400 text-slate-950'
                                : 'hover:bg-white/15 text-white/90'
                            }`}
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={cycleAspectMode}
                            aria-label={`${t.playerAspectFitLabel}: ${aspectModeLabel}`}
                            title={`${t.playerAspectFitLabel}: ${aspectModeLabel}`}
                            className="w-10 h-10 rounded-xl hover:bg-white/15 text-white/90 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Scaling className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setControlsLocked(true);
                              setControlsVisible(false);
                              setSleepMenuOpen(false);
                              setTimestampsOpen(false);
                              setSpeedMenuOpen(false);
                              setQualityMenuOpen(false);
                              showUnlockHintTemporarily();
                            }}
                            aria-label={t.playerLockControlsLabel}
                            title={t.playerLockControlsLabel}
                            className="w-10 h-10 rounded-xl hover:bg-white/15 text-white/90 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Lock className="w-4 h-4" />
                          </button>

                          {onSaveTimestamps && (
                            <button
                              type="button"
                              onClick={() => {
                                setTimestampsOpen((v) => !v);
                                setSleepMenuOpen(false);
                              }}
                              aria-pressed={timestampsOpen}
                              aria-label={t.playerTimestampsTitle}
                              title={t.playerTimestampsTitle}
                              className={`h-10 min-w-[40px] px-2 rounded-xl flex items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                                timestampsOpen
                                  ? 'th-cta'
                                  : timestampsList.length > 0
                                    ? 'bg-white/20 text-white'
                                    : 'hover:bg-white/15 text-white/90'
                              }`}
                            >
                              <BookmarkPlus className="w-4 h-4 shrink-0" />
                              {timestampsList.length > 0 && (
                                <span className="text-[10.5px] font-bold font-mono-ltr tabular-nums">
                                  <WesternDigits text={timestampsList.length} />
                                </span>
                              )}
                            </button>
                          )}

                          {renderSpeedMenu(false, false)}
                          {renderSubtitleMenu('bottom')}

                          {qualityOptions.length > 0 && (
                            <div className="relative" data-player-menu>
                              <button
                                type="button"
                                onClick={() => {
                                  setQualityMenuOpen((v) => !v);
                                  setSpeedMenuOpen(false);
                                  setSubtitleMenuOpen(false);
                                }}
                                aria-label={t.videoQualityLabel}
                                title={t.videoQualityLabel}
                                className="h-10 px-2 rounded-xl hover:bg-white/15 text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Settings className="w-4 h-4" />
                                <span className="hidden sm:inline font-mono-ltr tabular-nums">
                                  {activeQualityLabel}
                                </span>
                              </button>
                              {qualityMenuOpen && (
                                <div className="absolute bottom-12 right-0 w-36 rounded-2xl th-sheet shadow-2xl p-1.5 z-30">
                                  <div className="px-2.5 py-1 text-[11px] font-semibold th-muted text-center">
                                    {t.videoQualityLabel}
                                  </div>
                                  {qualityOptions.map((opt) => (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleSelectQuality(opt)}
                                      className={`w-full min-h-[36px] px-2.5 rounded-xl text-[12.5px] font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                                        selectedQuality === opt.id ? 'th-accent-soft' : 'th-sheet-item'
                                      }`}
                                    >
                                      <span className="font-mono-ltr tabular-nums">{opt.label}</span>
                                      {selectedQuality === opt.id && (
                                        <Check className="w-3.5 h-3.5 th-accent-text shrink-0" />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {!nativePipSupported && webPipSupported && (
                            <button
                              type="button"
                              onClick={() => void togglePip()}
                              aria-label={t.videoPipLabel}
                              className="w-10 h-10 rounded-xl hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <PictureInPicture2 className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void toggleFullscreen()}
                            aria-label={t.videoFullscreenLabel}
                            className="w-10 h-10 rounded-xl hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            {isFullscreen ? (
                              <Minimize className="w-4 h-4" />
                            ) : (
                              <Maximize className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : resolvedEmbedUrl ? (
            <div className="relative w-full h-full flex flex-col items-center justify-center">
              {audioOnly && (
                <div className="px-4 py-2.5 bg-amber-500/20 border-b border-amber-400/30 text-amber-100 text-[12px] leading-relaxed w-full shrink-0 flex items-center justify-between gap-3 flex-wrap">
                  <span className="flex-1 min-w-[180px]">{t.videoBgAudioEmbedNote}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {renderDownloadOrHandoffAction(
                      'min-h-[34px] px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer',
                      true
                    )}
                    {renderExternalAction(
                      'min-h-[34px] px-3 rounded-full th-cta text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0',
                      true
                    )}
                  </div>
                </div>
              )}
              <iframe
                ref={iframeRef}
                src={resolvedEmbedUrl}
                title={link.title}
                onLoad={() => {
                  const win = iframeRef.current?.contentWindow;
                  if (win && info.kind === 'youtube') {
                    try {
                      win.postMessage(JSON.stringify({ event: 'listening' }), '*');
                    } catch {
                      // Non-fatal
                    }
                  }
                }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className={`w-full border-0 bg-black flex-1 ${
                  info.kind === 'tiktok' || info.kind === 'instagram'
                    ? 'max-w-md mx-auto'
                    : 'w-full max-h-[82vh] aspect-video'
                }`}
              />
              {/* External SRT/VTT subtitle overlay synced to YouTube iframe time */}
              {!audioOnly && info.kind === 'youtube' && activeSubtitleText && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute inset-x-4 bottom-16 sm:bottom-20 z-20 flex justify-center"
                >
                  <div
                    dir="auto"
                    className="max-w-[92%] px-3.5 py-1.5 rounded-xl bg-black/80 text-white text-[14.5px] sm:text-[16px] font-semibold leading-snug text-center whitespace-pre-line shadow-lg"
                  >
                    {activeSubtitleText}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-sm mx-auto px-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-300 flex items-center justify-center mx-auto">
                <AlertCircle className="w-7 h-7" />
              </div>
              <p className="text-[14.5px] text-white/85 leading-relaxed">{t.videoPlaybackError}</p>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (tryOpenInOriginalApp(link.url)) {
                    e.preventDefault();
                  }
                }}
                className="min-h-[44px] px-6 rounded-full th-cta text-sm font-bold inline-flex items-center gap-2 transition-colors shadow-md"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t.openInOriginalApp(info.platformLabel)}</span>
              </a>
            </div>
          )}

          {/* Queue Drawer Overlay (Theme-Matched) */}
          {hasQueue && queueOpen && (
            <div className="absolute inset-y-0 end-0 w-full max-w-xs th-sheet shadow-2xl z-30 flex flex-col">
              <div className="px-4 py-3 border-b border-[var(--th-border)] flex items-center justify-between gap-2 shrink-0">
                <div className="text-[14px] font-bold truncate">
                  {t.queueTitle(queueIndex + 1, queue.length)}
                </div>
                <button
                  type="button"
                  onClick={() => setQueueOpen(false)}
                  aria-label={t.close}
                  className="w-9 h-9 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-3.5 py-2.5 border-b border-[var(--th-border)] shrink-0 space-y-2">
                <button
                  type="button"
                  onClick={() => setAutoPlayNext((v) => !v)}
                  aria-pressed={autoPlayNext}
                  className={`w-full min-h-[38px] px-3 rounded-xl text-[12.5px] font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                    autoPlayNext ? 'th-accent-soft' : 'th-pill'
                  }`}
                >
                  <span>{t.autoPlayQueueLabel}</span>
                  <span className="font-mono-ltr text-[11px] font-bold">
                    {autoPlayNext ? 'ON' : 'OFF'}
                  </span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={cycleRepeatMode}
                    aria-pressed={repeatMode !== 'off'}
                    className={`flex-1 min-h-[36px] px-2.5 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      repeatMode !== 'off' ? 'th-accent-soft' : 'th-pill'
                    }`}
                  >
                    <RepeatIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{repeatAriaLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomLimitInput(
                        playLimitRemaining !== null ? String(playLimitRemaining) : ''
                      );
                      setRepeatLimitModalOpen(true);
                    }}
                    className={`min-h-[36px] px-3 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 transition-colors ${
                      playLimitRemaining !== null ? 'bg-amber-400 text-black' : 'th-pill'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono-ltr tabular-nums">
                      {playLimitRemaining !== null
                        ? t.playLimitRemainingBadge(playLimitRemaining)
                        : '∞'}
                    </span>
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {queue.map((item, idx) => {
                  const isCurrent = item.id === link.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => goToQueueItem(item)}
                      className={`w-full p-2 rounded-xl flex items-center gap-2.5 text-start cursor-pointer transition-colors ${
                        isCurrent ? 'th-accent-soft' : 'th-sheet-item'
                      }`}
                    >
                      <span className="text-[11.5px] font-mono-ltr tabular-nums th-muted w-5 text-center shrink-0">
                        {isCurrent ? (
                          <Play className="w-3.5 h-3.5 fill-current th-accent-text mx-auto" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <div className="w-12 aspect-video rounded-lg overflow-hidden bg-[var(--th-pill-bg)] shrink-0">
                        {item.img ? (
                          <img
                            src={item.img}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center th-muted">
                            <Headphones className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>
                      <span className="flex-1 min-w-0 text-[12.5px] font-medium line-clamp-2 leading-snug">
                        {item.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Continuous Play Count Limit Picker Modal (Theme-Matched) */}
          {repeatLimitModalOpen && (
            <div
              className="absolute inset-0 z-40 th-overlay flex items-center justify-center p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) setRepeatLimitModalOpen(false);
              }}
              role="dialog"
              aria-modal="true"
              aria-label={t.playLimitModalTitle}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xs rounded-2xl th-sheet p-4 shadow-2xl space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Repeat className="w-4 h-4 th-accent-text shrink-0" />
                    <h3 className="text-[14.5px] font-bold truncate">
                      {t.playLimitModalTitle}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRepeatLimitModalOpen(false)}
                    aria-label={t.close}
                    className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-[12.5px] th-muted leading-relaxed">
                  {t.playLimitModalDesc}
                </p>

                <div className="grid grid-cols-3 gap-2">
                  {PLAY_LIMIT_PRESETS.map((n) => {
                    const active = playLimitRemaining === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => applyPlayLimit(n)}
                        className={`min-h-[42px] rounded-xl text-[14px] font-bold font-mono-ltr tabular-nums cursor-pointer transition-colors ${
                          active ? 'th-cta' : 'th-pill'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number.parseInt(customLimitInput.replace(/\D/g, ''), 10);
                    if (Number.isFinite(parsed) && parsed > 0) {
                      applyPlayLimit(parsed);
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="number"
                    dir="ltr"
                    lang="en"
                    min={1}
                    max={999}
                    inputMode="numeric"
                    value={customLimitInput}
                    onChange={(e) =>
                      setCustomLimitInput(
                        toWesternDigits(e.target.value).replace(/\D/g, '').slice(0, 3)
                      )
                    }
                    placeholder={t.playLimitCustomPlaceholder}
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl th-input border border-[var(--th-border)] text-[13.5px] focus:outline-none tabular-nums font-mono-ltr"
                  />
                  <button
                    type="submit"
                    disabled={!customLimitInput}
                    className="h-10 px-4 rounded-xl th-cta disabled:opacity-45 text-[13px] font-bold cursor-pointer shrink-0 transition-colors"
                  >
                    {t.playLimitApplyBtn}
                  </button>
                </form>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--th-border)]">
                  <button
                    type="button"
                    onClick={() => applyPlayLimit(null)}
                    className="flex-1 h-10 rounded-xl th-pill text-[12.5px] font-semibold cursor-pointer transition-colors"
                  >
                    {t.playLimitUnlimitedBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepeatLimitModalOpen(false)}
                    className="flex-1 h-10 rounded-xl th-sheet-item th-muted text-[12.5px] font-medium cursor-pointer transition-colors"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Sleep Timer Picker Modal (Theme-Matched) */}
          {sleepMenuOpen && (
            <div
              className="absolute inset-0 z-40 th-overlay flex items-center justify-center p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) setSleepMenuOpen(false);
              }}
              role="dialog"
              aria-modal="true"
              aria-label={t.playerSleepTimerLabel}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xs rounded-2xl th-sheet p-4 shadow-2xl space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Moon className="w-4 h-4 th-accent-text shrink-0" />
                    <h3 className="text-[14.5px] font-bold truncate">
                      {t.playerSleepTimerLabel}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSleepMenuOpen(false)}
                    aria-label={t.close}
                    className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {SLEEP_TIMER_PRESETS.map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => {
                        setSleepEndOfTrack(false);
                        setSleepEndAt(Date.now() + min * 60 * 1000);
                        setSleepMenuOpen(false);
                      }}
                      className="min-h-[42px] px-3 rounded-xl th-pill hover:bg-[var(--th-accent-soft)] text-[13px] font-semibold cursor-pointer transition-colors"
                    >
                      <WesternDigits text={t.playerSleepTimerMinutes(min)} />
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSleepEndAt(null);
                    setSleepRemainingSec(null);
                    setSleepEndOfTrack(true);
                    setSleepMenuOpen(false);
                  }}
                  className={`w-full min-h-[42px] px-3 rounded-xl text-[13px] font-semibold cursor-pointer transition-colors ${
                    sleepEndOfTrack ? 'th-cta' : 'th-pill'
                  }`}
                >
                  {t.playerSleepTimerEndOfTrack}
                </button>

                {(sleepEndAt || sleepEndOfTrack) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSleepEndAt(null);
                      setSleepRemainingSec(null);
                      setSleepEndOfTrack(false);
                      setSleepMenuOpen(false);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 text-[12.5px] font-semibold cursor-pointer transition-colors"
                  >
                    {t.playerSleepTimerOff}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Timestamps / Bookmarks Panel (Theme-Matched) */}
          {timestampsOpen && onSaveTimestamps && (
            <div
              className="absolute inset-0 z-40 th-overlay flex items-center justify-center p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) setTimestampsOpen(false);
              }}
              role="dialog"
              aria-modal="true"
              aria-label={t.playerTimestampsTitle}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl th-sheet p-4 shadow-2xl max-h-[80%] flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookmarkPlus className="w-4 h-4 th-accent-text shrink-0" />
                    <h3 className="text-[14.5px] font-bold truncate">
                      {t.playerTimestampsTitle}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTimestampsOpen(false)}
                    aria-label={t.close}
                    className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddTimestamp();
                  }}
                  className="flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    value={timestampDraft}
                    onChange={(e) => setTimestampDraft(e.target.value)}
                    placeholder={t.playerTimestampPlaceholder}
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl th-input border border-[var(--th-border)] text-[13px] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-10 px-3.5 rounded-xl th-cta text-[12.5px] font-bold cursor-pointer shrink-0 font-mono-ltr tabular-nums"
                  >
                    + <WesternDigits text={formatTime(currentTime)} />
                  </button>
                </form>

                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
                  {timestampsList.length === 0 ? (
                    <p className="text-[12.5px] th-muted text-center py-6 leading-relaxed">
                      {t.playerTimestampsEmpty}
                    </p>
                  ) : (
                    timestampsList.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl th-pill transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handleJumpToTimestamp(entry.sec)}
                          aria-label={t.playerJumpToTimestampAria(entry.label)}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-start cursor-pointer"
                        >
                          <span className="px-2 py-0.5 rounded-lg th-accent-soft text-[11.5px] font-mono-ltr font-bold tabular-nums shrink-0">
                            {formatTime(entry.sec)}
                          </span>
                          <span className="text-[13px] truncate">{entry.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTimestamp(entry.id)}
                          aria-label={t.playerDeleteTimestampAria}
                          className="w-8 h-8 rounded-lg hover:bg-rose-500/20 th-muted hover:text-rose-500 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sleep timer expired toast */}
          {sleepExpiredNotice && (
            <div className="absolute top-16 inset-x-4 z-40 flex justify-center pointer-events-none">
              <div className="px-4 py-2 rounded-full th-toast text-[12.5px] font-semibold shadow-xl flex items-center gap-2">
                <Moon className="w-4 h-4 shrink-0" />
                <span>{t.playerSleepTimerExpired}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Mini Audio Bar (Theme-Matched with Top Progress Bar) */}
      {minimized && (
        <div
          dir={dir}
          className="fixed bottom-4 inset-x-3 z-50 max-w-md mx-auto rounded-2xl th-sheet shadow-2xl overflow-hidden"
        >
          <div className="h-[2.5px] w-full bg-[var(--th-border)]" dir="ltr">
            <div
              className="h-full bg-[var(--th-accent)] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="px-3 py-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-start cursor-pointer"
            >
              {link.img ? (
                <img
                  src={link.img}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-xl object-cover shrink-0 bg-[var(--th-pill-bg)]"
                />
              ) : (
                <span className="w-10 h-10 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
                  {isLocalAudio ? (
                    <Music2 className="w-5 h-5" />
                  ) : (
                    <Headphones className="w-5 h-5" />
                  )}
                </span>
              )}
              <div className="min-w-0">
                <div className="text-[13px] font-bold truncate leading-snug">{link.title}</div>
                <div className="text-[11px] th-muted tabular-nums font-mono-ltr mt-0.5 truncate" dir="ltr">
                  {formatTime(currentTime)} / {formatTime(duration)}
                  {hasQueue ? ` · ${queueIndex + 1}/${queue.length}` : ''}
                  {playLimitRemaining !== null
                    ? ` · ${t.playLimitRemainingBadge(playLimitRemaining)}`
                    : ''}
                </div>
              </div>
            </button>

            {hasQueue && (
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => canGoPrev && goToQueueItem(queue[queueIndex - 1], true)}
                aria-label={t.prevTrackLabel}
                className="w-9 h-9 rounded-full th-icon-btn disabled:opacity-30 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? t.videoPauseLabel : t.videoPlayLabel}
              className="w-10 h-10 rounded-full th-cta flex items-center justify-center shrink-0 cursor-pointer shadow-md"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ms-0.5" />
              )}
            </button>

            {hasQueue && (
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => canGoNext && goToQueueItem(queue[queueIndex + 1], true)}
                aria-label={t.nextTrackLabel}
                className="w-9 h-9 rounded-full th-icon-btn disabled:opacity-30 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleClose}
              aria-label={t.close}
              className="w-9 h-9 rounded-full th-icon-btn flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      {filtersMenuOpen && (
        <div
          className="fixed inset-0 z-[135] flex items-end sm:items-center justify-center th-overlay p-3"
          onClick={() => setFiltersMenuOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.playerFiltersTitle}
            className="w-full max-w-sm rounded-2xl th-sheet shadow-2xl p-4 space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 th-accent-text shrink-0" />
                <h4 className="text-[15px] font-bold th-text">{t.playerFiltersTitle}</h4>
              </div>
              <button
                type="button"
                onClick={() => setFiltersMenuOpen(false)}
                aria-label={t.close}
                className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-[68vh] overflow-y-auto pe-0.5">
              {AUDIO_FILTER_OPTIONS.map((preset) => {
                const active = audioFilter === preset;
                const meta = getFilterMeta(preset);
                return (
                  <div key={preset} className="space-y-2">
                    <button
                      type="button"
                      onClick={() => handleSelectAudioFilter(preset)}
                      aria-pressed={active}
                      className={`w-full text-start px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer border ${
                        active
                          ? 'th-accent-soft border-[var(--th-accent)]'
                          : 'th-pill border-transparent'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold th-text truncate">{meta.label}</div>
                        <div className="text-[11.5px] th-muted truncate">{meta.desc}</div>
                      </div>
                      {active && <Check className="w-4 h-4 th-accent-text shrink-0" />}
                    </button>

                    {preset === 'custom' && active && (
                      <div
                        className="rounded-xl border th-border th-page p-3 space-y-2.5"
                        dir="ltr"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-bold th-muted">
                            -12 dB / +12 dB
                          </span>
                          <button
                            type="button"
                            onClick={handleResetEq}
                            className="px-2.5 py-1 rounded-lg th-pill text-[11px] font-bold cursor-pointer"
                          >
                            {t.playerEqResetBtn}
                          </button>
                        </div>
                        <div className="space-y-2">
                          {EQ_BAND_FREQUENCIES.map((freq, idx) => {
                            const val = customEqGains[idx] ?? 0;
                            const freqLabel = freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
                            const formattedVal = val > 0 ? `+${val}` : `${val}`;
                            return (
                              <div key={freq} className="flex items-center gap-2.5">
                                <span className="w-10 text-[11px] font-bold font-mono-ltr tabular-nums th-muted shrink-0">
                                  {freqLabel}Hz
                                </span>
                                <input
                                  type="range"
                                  min={-12}
                                  max={12}
                                  step={1}
                                  value={val}
                                  onChange={(e) => handleEqBandChange(idx, Number(e.target.value))}
                                  aria-label={`${freqLabel}Hz`}
                                  className="flex-1 h-2 accent-[var(--th-accent)] cursor-pointer"
                                />
                                <span className="w-11 text-end text-[11px] font-bold font-mono-ltr tabular-nums th-text shrink-0">
                                  {formattedVal}dB
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {playerToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 rounded-full th-toast text-[12.5px] font-semibold shadow-xl pointer-events-none whitespace-nowrap max-w-[90vw] truncate"
        >
          {playerToast}
        </div>
      )}
    </>
  );
}
