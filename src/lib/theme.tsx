import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AppTheme =
  | 'whatsapp'
  | 'facebook'
  | 'youtube'
  | 'gold'
  | 'ice'
  | 'dark'
  | 'glass'
  | 'lavender'
  | 'telegram'
  | 'instagram'
  | 'emerald'
  | 'mobiliscare'
  | 'frost';

export const THEME_STORAGE_KEY = 'sharelink_theme';

export interface ThemeMeta {
  id: AppTheme;
  themeColor: string;
  previewBg: string;
  previewBar: string;
  previewAccent: string;
  previewSurface: string;
  colorScheme: 'light' | 'dark';
}

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: 'whatsapp',
    themeColor: '#008069',
    previewBg: '#EFEAE2',
    previewBar: '#008069',
    previewAccent: '#25D366',
    previewSurface: '#D9FDD3',
    colorScheme: 'light',
  },
  {
    id: 'facebook',
    themeColor: '#1877F2',
    previewBg: '#F0F2F5',
    previewBar: '#1877F2',
    previewAccent: '#1877F2',
    previewSurface: '#E7F3FF',
    colorScheme: 'light',
  },
  {
    id: 'youtube',
    themeColor: '#FFFFFF',
    previewBg: '#FFFFFF',
    previewBar: '#FFFFFF',
    previewAccent: '#FF0000',
    previewSurface: '#F2F2F2',
    colorScheme: 'light',
  },
  {
    id: 'gold',
    themeColor: '#B8860B',
    previewBg: '#FAF6EC',
    previewBar: '#B8860B',
    previewAccent: '#D4AF37',
    previewSurface: '#F5E9C8',
    colorScheme: 'light',
  },
  {
    id: 'ice',
    themeColor: '#DCEEFF',
    previewBg: '#E3F2FD',
    previewBar: '#7DD3FC',
    previewAccent: '#0284C7',
    previewSurface: 'rgba(255,255,255,0.75)',
    colorScheme: 'light',
  },
  {
    id: 'dark',
    themeColor: '#121212',
    previewBg: '#0F0F0F',
    previewBar: '#1F1F23',
    previewAccent: '#818CF8',
    previewSurface: '#2C2C32',
    colorScheme: 'dark',
  },
  {
    id: 'glass',
    themeColor: '#1B2542',
    previewBg: '#1D2948',
    previewBar: 'rgba(255,255,255,0.22)',
    previewAccent: '#38BDF8',
    previewSurface: 'rgba(255,255,255,0.28)',
    colorScheme: 'dark',
  },
  {
    id: 'lavender',
    themeColor: '#D6B2E6',
    previewBg: '#F8F4FB',
    previewBar: '#D8B4E8',
    previewAccent: '#4B009C',
    previewSurface: '#E7DDF4',
    colorScheme: 'light',
  },
  {
    id: 'telegram',
    themeColor: '#229ED9',
    previewBg: '#F0F6FA',
    previewBar: '#229ED9',
    previewAccent: '#2AABEE',
    previewSurface: '#E1F3FC',
    colorScheme: 'light',
  },
  {
    id: 'instagram',
    themeColor: '#C13584',
    previewBg: '#FAFAFA',
    previewBar: '#C13584',
    previewAccent: '#E1306C',
    previewSurface: '#FDE8F0',
    colorScheme: 'light',
  },
  {
    id: 'emerald',
    themeColor: '#0B3D2E',
    previewBg: '#0A251C',
    previewBar: '#0B3D2E',
    previewAccent: '#10B981',
    previewSurface: '#184435',
    colorScheme: 'dark',
  },
  {
    id: 'mobiliscare',
    themeColor: '#008A3E',
    previewBg: '#F3F6F4',
    previewBar: '#008A3E',
    previewAccent: '#00A651',
    previewSurface: '#E6F6EC',
    colorScheme: 'light',
  },
  {
    id: 'frost',
    themeColor: '#CBE8FB',
    previewBg: '#DCEFFB',
    previewBar: '#EFF8FF',
    previewAccent: '#0284C7',
    previewSurface: 'rgba(255,255,255,0.85)',
    colorScheme: 'light',
  },
];

function readInitialTheme(): AppTheme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (
      saved === 'whatsapp' ||
      saved === 'facebook' ||
      saved === 'youtube' ||
      saved === 'gold' ||
      saved === 'ice' ||
      saved === 'dark' ||
      saved === 'glass' ||
      saved === 'lavender' ||
      saved === 'telegram' ||
      saved === 'instagram' ||
      saved === 'emerald' ||
      saved === 'mobiliscare' ||
      saved === 'frost'
    ) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'youtube';
}

interface ThemeContextValue {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  themeMeta: ThemeMeta;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => readInitialTheme());

  const themeMeta = useMemo(
    () => THEME_OPTIONS.find((opt) => opt.id === theme) || THEME_OPTIONS[2],
    [theme]
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTag = document.querySelector('meta[name="theme-color"]');
    if (metaTag) {
      metaTag.setAttribute('content', themeMeta.themeColor);
    }
  }, [theme, themeMeta.themeColor]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, themeMeta }),
    [theme, setTheme, themeMeta]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
