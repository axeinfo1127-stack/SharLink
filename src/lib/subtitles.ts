export type YouTubeCaptionLang = 'off' | 'app' | 'ar' | 'en' | 'fr' | 'es' | 'de';

export const YOUTUBE_CAPTION_LANG_OPTIONS: readonly YouTubeCaptionLang[] = [
  'off',
  'app',
  'ar',
  'en',
  'fr',
  'es',
  'de',
] as const;

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

export function resolveYouTubeCaptionLang(
  pref: YouTubeCaptionLang,
  appLang: string
): string | null {
  if (pref === 'off') return null;
  if (pref === 'app') {
    const base = (appLang || 'ar').toLowerCase().split('-')[0];
    return /^[a-z]{2}$/.test(base) ? base : 'ar';
  }
  return pref;
}

function parseTimestamp(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length < 2 || parts.length > 3) return null;

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (parts.length === 3) {
    hours = Number(parts[0]);
    minutes = Number(parts[1]);
    seconds = Number(parts[2]);
  } else {
    minutes = Number(parts[0]);
    seconds = Number(parts[1]);
  }

  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds;
}

function stripSubtitleMarkup(text: string): string {
  return text
    .replace(/\{\\[^}]*\}/g, '') // Strip ASS/SSA override tags like {\an8}
    .replace(/<[^>]+>/g, '') // Strip HTML/VTT tags safely
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

/**
 * Parses SRT and WebVTT subtitle text into sorted plain-text cues.
 * Plain text only (safe to render directly in React JSX without HTML injection).
 */
export function parseSubtitleText(raw: string): SubtitleCue[] {
  const normalized = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;

    // Skip WebVTT header / NOTE / STYLE / REGION blocks
    const first = lines[0].trim();
    if (
      first.startsWith('WEBVTT') ||
      first.startsWith('NOTE') ||
      first.startsWith('STYLE') ||
      first.startsWith('REGION')
    ) {
      continue;
    }

    // Find the timing line (either line 0 or line 1 after numeric cue index)
    let timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) continue;

    const timingLine = lines[timingIdx];
    const arrowParts = timingLine.split('-->');
    if (arrowParts.length !== 2) continue;

    const startStr = arrowParts[0].trim().split(/\s+/)[0];
    const endStr = arrowParts[1].trim().split(/\s+/)[0];

    const start = parseTimestamp(startStr);
    const end = parseTimestamp(endStr);
    if (start === null || end === null || end <= start) continue;

    const textLines = lines
      .slice(timingIdx + 1)
      .map((l) => stripSubtitleMarkup(l))
      .filter(Boolean);

    if (textLines.length === 0) continue;

    cues.push({
      start,
      end,
      text: textLines.join('\n'),
    });
  }

  cues.sort((a, b) => a.start - b.start || a.end - b.end);
  return cues;
}

/**
 * Finds all active cue texts at the given playback time in seconds.
 */
export function findActiveCueText(cues: SubtitleCue[], timeSec: number): string {
  if (cues.length === 0 || !Number.isFinite(timeSec) || timeSec < 0) return '';
  const active: string[] = [];
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (cue.start > timeSec) break;
    if (cue.end >= timeSec) {
      active.push(cue.text);
    }
  }
  return active.join('\n');
}

/**
 * Converts a SubtitleCue array into a WebVTT Blob URL (useful for native <track> elements).
 */
export function formatSubtitleOffsetLabel(offsetSec: number): string {
  const rounded = Math.round(offsetSec * 2) / 2;
  if (rounded === 0) return '0s';
  return `${rounded > 0 ? '+' : ''}${rounded}s`;
}
