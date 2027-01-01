export interface YouTubePlaylistVideoItem {
  videoId: string;
  url: string;
  title: string;
  thumbnailUrl: string;
  duration?: string;
}

export interface YouTubePlaylistResult {
  playlistId: string;
  title: string;
  items: YouTubePlaylistVideoItem[];
  error?: string;
}

const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,80}$/;

export function extractYouTubePlaylistId(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (
      host !== 'youtube.com' &&
      !host.endsWith('.youtube.com') &&
      host !== 'youtu.be' &&
      host !== 'youtube-nocookie.com'
    ) {
      return null;
    }
    const listId = parsed.searchParams.get('list')?.trim() || '';
    if (!listId || !PLAYLIST_ID_RE.test(listId)) {
      return null;
    }
    // Skip dynamic/personal YouTube mix lists that aren't shareable playlists
    if (listId === 'WL' || listId === 'LL' || listId === 'HL' || listId === 'LM') {
      return null;
    }
    return listId;
  } catch {
    return null;
  }
}

export function isYouTubePlaylistUrl(rawUrl: string): boolean {
  return extractYouTubePlaylistId(rawUrl) !== null;
}

interface ShareLinkPlaylistBridge {
  fetchYouTubePlaylist?: (rawUrl: string, callbackId: string) => void;
}

interface PlaylistWindow {
  ShareLinkNative?: ShareLinkPlaylistBridge;
  __SHARELINK_PLAYLIST_CBS__?: Record<string, (result: YouTubePlaylistResult) => void>;
  __resolveShareLinkPlaylist?: (callbackId: string, jsonText: string) => void;
}

let playlistCbCounter = 0;

function fetchNativeYouTubePlaylist(rawUrl: string): Promise<YouTubePlaylistResult | null> {
  const win = window as unknown as PlaylistWindow;
  const bridge = win.ShareLinkNative;
  if (!bridge || typeof bridge.fetchYouTubePlaylist !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    if (!win.__SHARELINK_PLAYLIST_CBS__) {
      win.__SHARELINK_PLAYLIST_CBS__ = {};
    }
    if (!win.__resolveShareLinkPlaylist) {
      win.__resolveShareLinkPlaylist = (id: string, jsonText: string) => {
        const cb = win.__SHARELINK_PLAYLIST_CBS__?.[id];
        if (!cb) return;
        delete win.__SHARELINK_PLAYLIST_CBS__?.[id];
        try {
          const parsed = JSON.parse(jsonText) as Partial<YouTubePlaylistResult>;
          const items = Array.isArray(parsed.items)
            ? parsed.items.filter(
                (it): it is YouTubePlaylistVideoItem =>
                  Boolean(
                    it &&
                      typeof it.videoId === 'string' &&
                      typeof it.url === 'string' &&
                      typeof it.title === 'string'
                  )
              )
            : [];
          cb({
            playlistId: typeof parsed.playlistId === 'string' ? parsed.playlistId : '',
            title: typeof parsed.title === 'string' ? parsed.title : '',
            items,
            error: typeof parsed.error === 'string' ? parsed.error : undefined,
          });
        } catch {
          cb({ playlistId: '', title: '', items: [], error: 'parse_error' });
        }
      };
    }

    const cbId = `pl_${Date.now()}_${++playlistCbCounter}`;
    const timeoutId = window.setTimeout(() => {
      if (win.__SHARELINK_PLAYLIST_CBS__?.[cbId]) {
        delete win.__SHARELINK_PLAYLIST_CBS__[cbId];
        resolve(null);
      }
    }, 90000);

    win.__SHARELINK_PLAYLIST_CBS__[cbId] = (result) => {
      window.clearTimeout(timeoutId);
      resolve(result);
    };

    try {
      bridge.fetchYouTubePlaylist?.(rawUrl, cbId);
    } catch {
      window.clearTimeout(timeoutId);
      delete win.__SHARELINK_PLAYLIST_CBS__[cbId];
      resolve(null);
    }
  });
}

function normalizePlaylistItems(raw: unknown): YouTubePlaylistVideoItem[] {
  if (!Array.isArray(raw)) return [];
  const toLatin = (s: string) =>
    s
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  return raw
    .filter(
      (it): it is YouTubePlaylistVideoItem =>
        Boolean(
          it &&
            typeof it.videoId === 'string' &&
            typeof it.url === 'string' &&
            typeof it.title === 'string'
        )
    )
    .map((it) => ({
      ...it,
      title: toLatin(it.title),
      duration: typeof it.duration === 'string' ? toLatin(it.duration) : it.duration,
    }));
}

export async function fetchYouTubePlaylist(rawUrl: string): Promise<YouTubePlaylistResult> {
  const listId = extractYouTubePlaylistId(rawUrl);
  if (!listId) {
    return { playlistId: '', title: '', items: [], error: 'invalid_url' };
  }

  // 1) In standalone Android APK, use Kotlin native bridge directly
  if (typeof window !== 'undefined') {
    const win = window as unknown as PlaylistWindow;
    if (typeof win.ShareLinkNative?.fetchYouTubePlaylist === 'function') {
      const nativeRes = await fetchNativeYouTubePlaylist(rawUrl);
      if (nativeRes) {
        return {
          ...nativeRes,
          items: normalizePlaylistItems(nativeRes.items),
        };
      }
    }
  }

  // 2) Web/PWA: use server-side proxy endpoint
  const res = await fetch(`/api/youtube-playlist?url=${encodeURIComponent(rawUrl)}`);
  const data = (await res.json()) as Partial<YouTubePlaylistResult>;
  if (!res.ok) {
    return {
      playlistId: listId,
      title: '',
      items: [],
      error: typeof data.error === 'string' ? data.error : 'fetch_failed',
    };
  }
  return {
    playlistId: typeof data.playlistId === 'string' ? data.playlistId : listId,
    title: typeof data.title === 'string' ? data.title : '',
    items: normalizePlaylistItems(data.items),
  };
}
