import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { SortOrder } from '../types';
import {
  YOUTUBE_CAPTION_LANG_OPTIONS,
  type YouTubeCaptionLang,
} from './subtitles';

export { YOUTUBE_CAPTION_LANG_OPTIONS, type YouTubeCaptionLang };

export type FontSizeOption = 'sm' | 'md' | 'lg' | 'xl';
export type FontWeightOption = 'normal' | 'bold';
export type SideAlign = 'left' | 'right';
export type ThumbSizeOption = 'sm' | 'md' | 'lg' | 'hidden';
export type ViewModeOption = 'list' | 'grid';
export type VideoPlayerMode = 'ask' | 'internal' | 'external';
export type PlayerSkin =
  | 'modern'
  | 'spotify'
  | 'apple'
  | 'youtube'
  | 'vinyl'
  | 'compact'
  | 'cassette'
  | 'cinema'
  | 'wave'
  | 'polaroid';
export type HomeLayout = 'modern' | 'editorial' | 'bento' | 'mobiliscare' | 'classic';
export type AudioFilterPreset =
  | 'off'
  | 'denoise'
  | 'dereverb'
  | 'voice'
  | 'bass'
  | 'night'
  | 'custom';

export const AUDIO_FILTER_OPTIONS: readonly AudioFilterPreset[] = [
  'off',
  'denoise',
  'dereverb',
  'voice',
  'bass',
  'night',
  'custom',
] as const;

export type SkipIntervalOption = 5 | 10 | 15 | 30;
export const SKIP_INTERVAL_OPTIONS: readonly SkipIntervalOption[] = [5, 10, 15, 30] as const;

export type AutoLockDelayOption = 0 | 30 | 60 | 300;
export const AUTO_LOCK_DELAY_OPTIONS: readonly AutoLockDelayOption[] = [0, 30, 60, 300] as const;

export type EqBandGains = [number, number, number, number, number];
export const EQ_BAND_FREQUENCIES: readonly [number, number, number, number, number] = [
  60, 230, 910, 3600, 14000,
] as const;
export const DEFAULT_EQ_GAINS: EqBandGains = [0, 0, 0, 0, 0];

export const PLAYER_SKIN_OPTIONS: readonly PlayerSkin[] = [
  'modern',
  'spotify',
  'apple',
  'youtube',
  'vinyl',
  'compact',
  'cassette',
  'cinema',
  'wave',
  'polaroid',
] as const;

export const HOME_LAYOUT_OPTIONS: readonly HomeLayout[] = [
  'modern',
  'editorial',
  'bento',
  'mobiliscare',
  'classic',
] as const;

export interface ExternalPlayerChoice {
  packageName: string;
  activityName?: string;
  label: string;
}

export interface DisplayPreferences {
  fontSize: FontSizeOption;
  fontWeight: FontWeightOption;
  imageAlign: SideAlign;
  textAlign: SideAlign;
  pageSize: number;
  thumbSize: ThumbSizeOption;
  showDate: boolean;
  showDomain: boolean;
  defaultSort: SortOrder;
  viewMode: ViewModeOption;
  videoPlayerMode: VideoPlayerMode;
  playerSkin: PlayerSkin;
  homeLayout: HomeLayout;
  externalPlayer: ExternalPlayerChoice | null;
  externalLinkApp: ExternalPlayerChoice | null;
  audioFilter: AudioFilterPreset;
  customEqGains: EqBandGains;
  skipSeconds: SkipIntervalOption;
  autoLockDelaySec: AutoLockDelayOption;
  youtubeCaptionLang: YouTubeCaptionLang;
}

export const PREFERENCES_STORAGE_KEY = 'sharelink_prefs';

export const PAGE_SIZE_OPTIONS = [5, 7, 10, 15, 20, 30, 50, 100, 0] as const;

export const THUMB_SIZE_CLASSES: Record<Exclude<ThumbSizeOption, 'hidden'>, string> = {
  sm: 'w-[26%] max-w-[96px] sm:w-28',
  md: 'w-[39%] max-w-[152px] sm:w-40',
  lg: 'w-[46%] max-w-[180px] sm:w-48',
};

export const DEFAULT_PREFERENCES: DisplayPreferences = {
  fontSize: 'md',
  fontWeight: 'normal',
  imageAlign: 'left',
  textAlign: 'right',
  pageSize: 7,
  thumbSize: 'md',
  showDate: true,
  showDomain: true,
  defaultSort: 'newest',
  viewMode: 'list',
  videoPlayerMode: 'ask',
  playerSkin: 'modern',
  homeLayout: 'modern',
  externalPlayer: null,
  externalLinkApp: null,
  audioFilter: 'off',
  customEqGains: [0, 0, 0, 0, 0],
  skipSeconds: 10,
  autoLockDelaySec: 30,
  youtubeCaptionLang: 'off',
};

export const FONT_SCALE_VALUES: Record<FontSizeOption, number> = {
  sm: 0.9,
  md: 1,
  lg: 1.12,
  xl: 1.24,
};

function clampPageSize(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_PREFERENCES.pageSize;
  const rounded = Math.round(num);
  if (rounded === 0) return 0; // 0 = show all links without pagination
  if (rounded < 3) return 3;
  if (rounded > 500) return 500;
  return rounded;
}

function readInitialPreferences(): DisplayPreferences {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<DisplayPreferences>;
    return {
      fontSize:
        parsed.fontSize === 'sm' ||
        parsed.fontSize === 'md' ||
        parsed.fontSize === 'lg' ||
        parsed.fontSize === 'xl'
          ? parsed.fontSize
          : DEFAULT_PREFERENCES.fontSize,
      fontWeight:
        parsed.fontWeight === 'normal' || parsed.fontWeight === 'bold'
          ? parsed.fontWeight
          : DEFAULT_PREFERENCES.fontWeight,
      imageAlign:
        parsed.imageAlign === 'left' || parsed.imageAlign === 'right'
          ? parsed.imageAlign
          : DEFAULT_PREFERENCES.imageAlign,
      textAlign:
        parsed.textAlign === 'left' || parsed.textAlign === 'right'
          ? parsed.textAlign
          : DEFAULT_PREFERENCES.textAlign,
      pageSize:
        parsed.pageSize !== undefined
          ? clampPageSize(parsed.pageSize)
          : DEFAULT_PREFERENCES.pageSize,
      thumbSize:
        parsed.thumbSize === 'sm' ||
        parsed.thumbSize === 'md' ||
        parsed.thumbSize === 'lg' ||
        parsed.thumbSize === 'hidden'
          ? parsed.thumbSize
          : DEFAULT_PREFERENCES.thumbSize,
      showDate:
        typeof parsed.showDate === 'boolean'
          ? parsed.showDate
          : DEFAULT_PREFERENCES.showDate,
      showDomain:
        typeof parsed.showDomain === 'boolean'
          ? parsed.showDomain
          : DEFAULT_PREFERENCES.showDomain,
      defaultSort:
        parsed.defaultSort === 'newest' ||
        parsed.defaultSort === 'oldest' ||
        parsed.defaultSort === 'title'
          ? parsed.defaultSort
          : DEFAULT_PREFERENCES.defaultSort,
      viewMode:
        parsed.viewMode === 'list' || parsed.viewMode === 'grid'
          ? parsed.viewMode
          : DEFAULT_PREFERENCES.viewMode,
      videoPlayerMode:
        parsed.videoPlayerMode === 'ask' ||
        parsed.videoPlayerMode === 'internal' ||
        parsed.videoPlayerMode === 'external'
          ? parsed.videoPlayerMode
          : DEFAULT_PREFERENCES.videoPlayerMode,
      playerSkin:
        parsed.playerSkin === 'modern' ||
        parsed.playerSkin === 'spotify' ||
        parsed.playerSkin === 'apple' ||
        parsed.playerSkin === 'youtube' ||
        parsed.playerSkin === 'vinyl' ||
        parsed.playerSkin === 'compact' ||
        parsed.playerSkin === 'cassette' ||
        parsed.playerSkin === 'cinema' ||
        parsed.playerSkin === 'wave' ||
        parsed.playerSkin === 'polaroid'
          ? parsed.playerSkin
          : DEFAULT_PREFERENCES.playerSkin,
      homeLayout:
        parsed.homeLayout === 'modern' ||
        parsed.homeLayout === 'editorial' ||
        parsed.homeLayout === 'bento' ||
        parsed.homeLayout === 'mobiliscare' ||
        parsed.homeLayout === 'classic'
          ? parsed.homeLayout
          : DEFAULT_PREFERENCES.homeLayout,
      externalPlayer:
        parsed.externalPlayer &&
        typeof parsed.externalPlayer.packageName === 'string' &&
        parsed.externalPlayer.packageName.trim() &&
        typeof parsed.externalPlayer.label === 'string'
          ? {
              packageName: parsed.externalPlayer.packageName,
              activityName:
                typeof parsed.externalPlayer.activityName === 'string'
                  ? parsed.externalPlayer.activityName
                  : '',
              label: parsed.externalPlayer.label,
            }
          : null,
      externalLinkApp:
        parsed.externalLinkApp &&
        typeof parsed.externalLinkApp.packageName === 'string' &&
        parsed.externalLinkApp.packageName.trim() &&
        typeof parsed.externalLinkApp.label === 'string'
          ? {
              packageName: parsed.externalLinkApp.packageName,
              activityName:
                typeof parsed.externalLinkApp.activityName === 'string'
                  ? parsed.externalLinkApp.activityName
                  : '',
              label: parsed.externalLinkApp.label,
            }
          : null,
      audioFilter:
        parsed.audioFilter === 'off' ||
        parsed.audioFilter === 'denoise' ||
        parsed.audioFilter === 'dereverb' ||
        parsed.audioFilter === 'voice' ||
        parsed.audioFilter === 'bass' ||
        parsed.audioFilter === 'night' ||
        parsed.audioFilter === 'custom'
          ? parsed.audioFilter
          : DEFAULT_PREFERENCES.audioFilter,
      customEqGains:
        Array.isArray(parsed.customEqGains) && parsed.customEqGains.length === 5
          ? (parsed.customEqGains.map((v) => {
              const num = Number(v);
              if (!Number.isFinite(num)) return 0;
              return Math.max(-12, Math.min(12, Math.round(num * 2) / 2));
            }) as EqBandGains)
          : DEFAULT_EQ_GAINS,
      skipSeconds:
        parsed.skipSeconds === 5 ||
        parsed.skipSeconds === 10 ||
        parsed.skipSeconds === 15 ||
        parsed.skipSeconds === 30
          ? parsed.skipSeconds
          : DEFAULT_PREFERENCES.skipSeconds,
      autoLockDelaySec:
        parsed.autoLockDelaySec === 0 ||
        parsed.autoLockDelaySec === 30 ||
        parsed.autoLockDelaySec === 60 ||
        parsed.autoLockDelaySec === 300
          ? parsed.autoLockDelaySec
          : DEFAULT_PREFERENCES.autoLockDelaySec,
      youtubeCaptionLang: YOUTUBE_CAPTION_LANG_OPTIONS.includes(
        parsed.youtubeCaptionLang as YouTubeCaptionLang
      )
        ? (parsed.youtubeCaptionLang as YouTubeCaptionLang)
        : DEFAULT_PREFERENCES.youtubeCaptionLang,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

interface PreferencesContextValue {
  prefs: DisplayPreferences;
  setFontSize: (size: FontSizeOption) => void;
  setFontWeight: (weight: FontWeightOption) => void;
  setImageAlign: (align: SideAlign) => void;
  setTextAlign: (align: SideAlign) => void;
  setPageSize: (size: number) => void;
  setThumbSize: (size: ThumbSizeOption) => void;
  setShowDate: (show: boolean) => void;
  setShowDomain: (show: boolean) => void;
  setDefaultSort: (sort: SortOrder) => void;
  setViewMode: (mode: ViewModeOption) => void;
  setVideoPlayerMode: (mode: VideoPlayerMode) => void;
  setPlayerSkin: (skin: PlayerSkin) => void;
  setHomeLayout: (layout: HomeLayout) => void;
  setExternalPlayer: (player: ExternalPlayerChoice | null) => void;
  setExternalLinkApp: (app: ExternalPlayerChoice | null) => void;
  setAudioFilter: (filter: AudioFilterPreset) => void;
  setCustomEqGains: (gains: EqBandGains) => void;
  setSkipSeconds: (seconds: SkipIntervalOption) => void;
  setAutoLockDelaySec: (seconds: AutoLockDelayOption) => void;
  setYoutubeCaptionLang: (lang: YouTubeCaptionLang) => void;
  resetPreferences: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<DisplayPreferences>(() => readInitialPreferences());

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-font-scale', prefs.fontSize);
    root.setAttribute('data-font-weight', prefs.fontWeight);
    root.setAttribute('data-home-layout', prefs.homeLayout);
    root.style.setProperty('--th-font-scale', String(FONT_SCALE_VALUES[prefs.fontSize]));
  }, [prefs.fontSize, prefs.fontWeight, prefs.homeLayout]);

  const updatePrefs = useCallback((patch: Partial<DisplayPreferences>) => {
    setPrefs((curr) => {
      const next = { ...curr, ...patch };
      try {
        window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const setFontSize = useCallback((fontSize: FontSizeOption) => {
    updatePrefs({ fontSize });
  }, [updatePrefs]);

  const setFontWeight = useCallback((fontWeight: FontWeightOption) => {
    updatePrefs({ fontWeight });
  }, [updatePrefs]);

  const setImageAlign = useCallback((imageAlign: SideAlign) => {
    updatePrefs({ imageAlign });
  }, [updatePrefs]);

  const setTextAlign = useCallback((textAlign: SideAlign) => {
    updatePrefs({ textAlign });
  }, [updatePrefs]);

  const setPageSize = useCallback((size: number) => {
    updatePrefs({ pageSize: clampPageSize(size) });
  }, [updatePrefs]);

  const setThumbSize = useCallback((thumbSize: ThumbSizeOption) => {
    updatePrefs({ thumbSize });
  }, [updatePrefs]);

  const setShowDate = useCallback((showDate: boolean) => {
    updatePrefs({ showDate });
  }, [updatePrefs]);

  const setShowDomain = useCallback((showDomain: boolean) => {
    updatePrefs({ showDomain });
  }, [updatePrefs]);

  const setDefaultSort = useCallback((defaultSort: SortOrder) => {
    updatePrefs({ defaultSort });
  }, [updatePrefs]);

  const setViewMode = useCallback((viewMode: ViewModeOption) => {
    updatePrefs({ viewMode });
  }, [updatePrefs]);

  const setVideoPlayerMode = useCallback((videoPlayerMode: VideoPlayerMode) => {
    updatePrefs({ videoPlayerMode });
  }, [updatePrefs]);

  const setPlayerSkin = useCallback((playerSkin: PlayerSkin) => {
    updatePrefs({ playerSkin });
  }, [updatePrefs]);

  const setHomeLayout = useCallback((homeLayout: HomeLayout) => {
    updatePrefs({ homeLayout });
  }, [updatePrefs]);

  const setExternalPlayer = useCallback((externalPlayer: ExternalPlayerChoice | null) => {
    updatePrefs({
      externalPlayer,
      ...(externalPlayer ? { videoPlayerMode: 'external' as const } : {}),
    });
  }, [updatePrefs]);

  const setExternalLinkApp = useCallback((externalLinkApp: ExternalPlayerChoice | null) => {
    updatePrefs({ externalLinkApp });
  }, [updatePrefs]);

  const setAudioFilter = useCallback((audioFilter: AudioFilterPreset) => {
    updatePrefs({ audioFilter });
  }, [updatePrefs]);

  const setCustomEqGains = useCallback((gains: EqBandGains) => {
    const clamped = gains.map((v) =>
      Math.max(-12, Math.min(12, Math.round(Number(v) * 2) / 2))
    ) as EqBandGains;
    updatePrefs({ customEqGains: clamped });
  }, [updatePrefs]);

  const setSkipSeconds = useCallback((skipSeconds: SkipIntervalOption) => {
    updatePrefs({ skipSeconds });
  }, [updatePrefs]);

  const setAutoLockDelaySec = useCallback((autoLockDelaySec: AutoLockDelayOption) => {
    updatePrefs({ autoLockDelaySec });
  }, [updatePrefs]);

  const setYoutubeCaptionLang = useCallback((youtubeCaptionLang: YouTubeCaptionLang) => {
    updatePrefs({ youtubeCaptionLang });
  }, [updatePrefs]);

  const resetPreferences = useCallback(() => {
    setPrefs(DEFAULT_PREFERENCES);
    try {
      window.localStorage.setItem(
        PREFERENCES_STORAGE_KEY,
        JSON.stringify(DEFAULT_PREFERENCES)
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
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
      setAudioFilter,
      setCustomEqGains,
      setSkipSeconds,
      setAutoLockDelaySec,
      setYoutubeCaptionLang,
      resetPreferences,
    }),
    [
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
      setAudioFilter,
      setCustomEqGains,
      setSkipSeconds,
      setAutoLockDelaySec,
      setYoutubeCaptionLang,
      resetPreferences,
    ]
  );

  return (
    <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}
