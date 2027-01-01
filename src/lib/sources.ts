export type LinkSourceId =
  | 'all'
  | 'youtube'
  | 'facebook'
  | 'tiktok'
  | 'instagram'
  | 'local'
  | 'images'
  | 'unwatched'
  | 'other';

export const SOURCE_ORDER: Array<Exclude<LinkSourceId, 'all' | 'local' | 'images' | 'unwatched'>> = [
  'youtube',
  'facebook',
  'tiktok',
  'instagram',
  'other',
];

export const HOME_FILTER_ORDER: LinkSourceId[] = [
  'all',
  'youtube',
  'facebook',
  'instagram',
  'tiktok',
  'local',
  'images',
  'unwatched',
];

export function getLinkSource(rawUrl: string): Exclude<LinkSourceId, 'all'> {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com'
    ) {
      return 'youtube';
    }
    if (
      host === 'facebook.com' ||
      host.endsWith('.facebook.com') ||
      host === 'fb.watch' ||
      host === 'fb.com' ||
      host === 'fb.gg'
    ) {
      return 'facebook';
    }
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      return 'tiktok';
    }
    if (
      host === 'instagram.com' ||
      host.endsWith('.instagram.com') ||
      host === 'instagr.am'
    ) {
      return 'instagram';
    }
  } catch {
    // Fallback to other for unparseable URLs
  }
  return 'other';
}
