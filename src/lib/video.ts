export type VideoKind =
  | 'direct'
  | 'hls'
  | 'dash'
  | 'local-video'
  | 'local-audio'
  | 'youtube'
  | 'vimeo'
  | 'dailymotion'
  | 'facebook'
  | 'tiktok'
  | 'instagram'
  | 'twitch';

export interface VideoSourceInfo {
  kind: VideoKind;
  platform:
    | 'youtube'
    | 'facebook'
    | 'tiktok'
    | 'instagram'
    | 'vimeo'
    | 'dailymotion'
    | 'twitch'
    | 'direct'
    | 'local';
  platformLabel: string;
  embedUrl?: string;
  videoId?: string;
  extension?: string;
  mimeHint?: string;
  needsServerResolve?: boolean;
  isOffline?: boolean;
}

export interface ResolvedVideoStream {
  label: string;
  quality: number;
  url: string;
  mimeType?: string;
}

export interface ResolvedVideoResponse {
  streams: ResolvedVideoStream[];
  finalUrl?: string;
  embedUrl?: string;
}

const DIRECT_VIDEO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  flv: 'video/x-flv',
  wmv: 'video/x-ms-wmv',
  '3gp': 'video/3gpp',
  '3g2': 'video/3gpp2',
  ts: 'video/mp2t',
  m3u8: 'application/x-mpegURL',
  mpd: 'application/dash+xml',
};

export function extractYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        ['shorts', 'embed', 'live', 'v'].includes(parts[0]) &&
        /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function buildYouTubeEmbedUrl(
  videoId: string,
  opts?: { captionLang?: string | null; hl?: string | null; startSec?: number }
): string {
  const params = new URLSearchParams({
    autoplay: '1',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
    enablejsapi: '1',
    fs: '1',
  });
  if (opts?.hl && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(opts.hl)) {
    params.set('hl', opts.hl);
  }
  if (opts?.captionLang && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(opts.captionLang)) {
    params.set('cc_load_policy', '1');
    params.set('cc_lang_pref', opts.captionLang);
  } else if (opts?.captionLang === null) {
    params.set('cc_load_policy', '0');
  }
  if (typeof opts?.startSec === 'number' && Number.isFinite(opts.startSec) && opts.startSec > 2) {
    params.set('start', String(Math.floor(opts.startSec)));
  }
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

export function detectVideoUrl(
  rawUrl: string,
  meta?: { mediaType?: 'video' | 'audio'; mediaMime?: string; mediaFileName?: string }
): VideoSourceInfo | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();

  // 0) Offline local media files (IndexedDB `local-media://`, Android SAF `content://`, or app-internal `android-local://`)
  if (
    lower.startsWith('local-media://') ||
    lower.startsWith('content://') ||
    lower.startsWith('android-local://')
  ) {
    const extMatch = (meta?.mediaFileName || trimmed).match(/\.([a-z0-9]{2,5})$/i);
    const lowerExt = extMatch ? extMatch[1].toLowerCase() : '';
    const audioExt = ['mp3', 'm4a', 'aac', 'wav', 'flac', 'opus', 'ogg', 'oga', 'amr', 'wma', 'weba'].includes(lowerExt);
    const isAudio =
      meta?.mediaType === 'audio' ||
      Boolean(meta?.mediaMime?.toLowerCase().startsWith('audio/')) ||
      audioExt;
    const ext = extMatch ? extMatch[1].toUpperCase() : isAudio ? 'AUDIO' : 'VIDEO';
    return {
      kind: isAudio ? 'local-audio' : 'local-video',
      platform: 'local',
      platformLabel: ext,
      extension: ext,
      mimeHint: meta?.mediaMime || (isAudio ? 'audio/*' : 'video/*'),
      isOffline: true,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const pathname = parsed.pathname;
  const lowerPath = pathname.toLowerCase();

  // 1) Direct video files & adaptive streams
  const extMatch = lowerPath.match(/\.([a-z0-9]{2,4})$/i);
  if (extMatch) {
    const ext = extMatch[1].toLowerCase();
    if (ext in DIRECT_VIDEO_MIME) {
      if (ext === 'm3u8') {
        return {
          kind: 'hls',
          platform: 'direct',
          platformLabel: 'HLS',
          extension: 'M3U8',
          mimeHint: DIRECT_VIDEO_MIME[ext],
        };
      }
      if (ext === 'mpd') {
        return {
          kind: 'dash',
          platform: 'direct',
          platformLabel: 'DASH',
          extension: 'MPD',
          mimeHint: DIRECT_VIDEO_MIME[ext],
        };
      }
      return {
        kind: 'direct',
        platform: 'direct',
        platformLabel: ext.toUpperCase(),
        extension: ext.toUpperCase(),
        mimeHint: DIRECT_VIDEO_MIME[ext],
      };
    }
  }

  // 2) YouTube
  const ytId = extractYouTubeId(trimmed);
  if (ytId) {
    return {
      kind: 'youtube',
      platform: 'youtube',
      platformLabel: 'YouTube',
      videoId: ytId,
      embedUrl: buildYouTubeEmbedUrl(ytId),
    };
  }

  // 3) Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = pathname.match(/(?:\/video)?\/(\d{6,12})/);
    if (m) {
      return {
        kind: 'vimeo',
        platform: 'vimeo',
        platformLabel: 'Vimeo',
        videoId: m[1],
        embedUrl: `https://player.vimeo.com/video/${m[1]}?autoplay=1&title=0&byline=0&portrait=0`,
      };
    }
  }

  // 4) Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const id =
      host === 'dai.ly'
        ? pathname.split('/').filter(Boolean)[0]
        : pathname.match(/\/video\/([a-zA-Z0-9]+)/)?.[1];
    if (id) {
      return {
        kind: 'dailymotion',
        platform: 'dailymotion',
        platformLabel: 'Dailymotion',
        videoId: id,
        embedUrl: `https://www.dailymotion.com/embed/video/${id}?autoplay=1`,
      };
    }
  }

  // 5) Facebook video / watch / reel / fb.watch
  if (
    host === 'fb.watch' ||
    host === 'fb.gg' ||
    ((host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.com') &&
      (lowerPath.includes('/watch') ||
        lowerPath.includes('/videos/') ||
        lowerPath.includes('/reel/') ||
        lowerPath.includes('/reels/') ||
        lowerPath.includes('/share/v/') ||
        lowerPath.includes('/share/r/') ||
        parsed.searchParams.has('v')))
  ) {
    return {
      kind: 'facebook',
      platform: 'facebook',
      platformLabel: 'Facebook',
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
        trimmed
      )}&show_text=0&autoplay=1`,
      needsServerResolve: true,
    };
  }

  // 6) TikTok
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const videoId = pathname.match(/\/video\/(\d{6,24})/)?.[1];
    const isShort = host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || lowerPath.startsWith('/t/');
    if (videoId) {
      return {
        kind: 'tiktok',
        platform: 'tiktok',
        platformLabel: 'TikTok',
        videoId,
        embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
        needsServerResolve: true,
      };
    }
    if (isShort) {
      return {
        kind: 'tiktok',
        platform: 'tiktok',
        platformLabel: 'TikTok',
        needsServerResolve: true,
      };
    }
  }

  // 7) Instagram Reels / TV
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    const m = pathname.match(/^\/(reel|reels|tv)\/([A-Za-z0-9_-]+)/);
    if (m) {
      const code = m[2];
      return {
        kind: 'instagram',
        platform: 'instagram',
        platformLabel: 'Instagram',
        videoId: code,
        embedUrl: `https://www.instagram.com/reel/${code}/embed/`,
        needsServerResolve: true,
      };
    }
  }

  // 8) Twitch video / clip
  if (host === 'twitch.tv' || host === 'clips.twitch.tv') {
    const parentHost =
      typeof window !== 'undefined' && window.location.hostname
        ? window.location.hostname
        : 'localhost';
    if (host === 'clips.twitch.tv') {
      const slug = pathname.split('/').filter(Boolean)[0];
      if (slug) {
        return {
          kind: 'twitch',
          platform: 'twitch',
          platformLabel: 'Twitch',
          videoId: slug,
          embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(
            slug
          )}&parent=${encodeURIComponent(parentHost)}&autoplay=true`,
        };
      }
    } else {
      const m = pathname.match(/\/videos\/(\d+)/);
      if (m) {
        return {
          kind: 'twitch',
          platform: 'twitch',
          platformLabel: 'Twitch',
          videoId: m[1],
          embedUrl: `https://player.twitch.tv/?video=${m[1]}&parent=${encodeURIComponent(
            parentHost
          )}&autoplay=true`,
        };
      }
    }
  }

  return null;
}

export function isVideoUrl(
  rawUrl: string,
  meta?: { mediaType?: 'video' | 'audio'; mediaMime?: string; mediaFileName?: string }
): boolean {
  return detectVideoUrl(rawUrl, meta) !== null;
}

export function isSocialPlatformVideo(info: VideoSourceInfo | null): boolean {
  return Boolean(info && info.platform !== 'direct' && info.platform !== 'local');
}

export function canUseInternalPlayer(info: VideoSourceInfo | null): boolean {
  if (!info) return false;
  return (
    info.platform === 'youtube' ||
    info.platform === 'local' ||
    info.platform === 'direct'
  );
}

export function tryOpenInOriginalApp(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.openInOriginalApp === 'function'
  ) {
    return Boolean(window.ShareLinkNative.openInOriginalApp(trimmed));
  }
  return false;
}

export async function fetchResolvedVideoSources(
  rawUrl: string
): Promise<ResolvedVideoResponse> {
  // Standalone APK without hosted backend won't have /api/video-source
  if (
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.fetchPreview === 'function'
  ) {
    return { streams: [] };
  }

  try {
    const res = await fetch(`/api/video-source?url=${encodeURIComponent(rawUrl)}`);
    if (!res.ok) return { streams: [] };
    const data = (await res.json()) as Partial<ResolvedVideoResponse>;
    const streams = Array.isArray(data.streams)
      ? data.streams.filter(
          (s): s is ResolvedVideoStream =>
            Boolean(s && typeof s.url === 'string' && typeof s.label === 'string')
        )
      : [];
    return {
      streams,
      finalUrl: typeof data.finalUrl === 'string' ? data.finalUrl : undefined,
      embedUrl: typeof data.embedUrl === 'string' ? data.embedUrl : undefined,
    };
  } catch {
    return { streams: [] };
  }
}
