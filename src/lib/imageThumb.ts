const IMAGE_EXT_REGEX = /\.(?:jpe?g|png|webp|gif|avif|bmp|svg)(?:[?#].*)?$/i;

export function isLocalImageUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  return rawUrl.trim().toLowerCase().startsWith('local-image://');
}

export function isPhonePath(raw: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim().toLowerCase();
  return (
    trimmed.startsWith('content://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('/storage/') ||
    trimmed.startsWith('/sdcard/') ||
    trimmed.startsWith('/mnt/') ||
    trimmed.startsWith('/data/user/') ||
    trimmed.startsWith('/data/data/')
  );
}

export function isDirectImageUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('data:image/') || isLocalImageUrl(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (IMAGE_EXT_REGEX.test(parsed.pathname + parsed.search)) return true;
    const formatParam = (parsed.searchParams.get('format') || parsed.searchParams.get('fm') || '').toLowerCase();
    if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(formatParam)) return true;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'i.imgur.com' ||
      host === 'pbs.twimg.com' ||
      host === 'images.unsplash.com' ||
      host === 'i.redd.it' ||
      host === 'i.pinimg.com' ||
      host === 'i.ytimg.com'
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function extractImageTitleFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1] || '';
    const cleaned = decodeURIComponent(last)
      .replace(/\.(?:jpe?g|png|webp|gif|avif|bmp|svg)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (cleaned && cleaned.length >= 2 && cleaned.length <= 80 && !/^[0-9a-f]{24,}$/i.test(cleaned)) {
      return cleaned;
    }
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  if (!dataUrl || !dataUrl.startsWith('data:')) return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const payload = dataUrl.slice(commaIdx + 1);
  if (dataUrl.slice(0, commaIdx).includes(';base64')) {
    const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
  }
  return payload.length;
}

export function formatCompactKB(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function compressImageElementToThumb(
  img: HTMLImageElement,
  maxSide = 480,
  quality = 0.72
): string {
  const w = Math.max(1, img.naturalWidth || img.width || 1);
  const h = Math.max(1, img.naturalHeight || img.height || 1);
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  // Fill neutral background so transparent PNGs become crisp JPEGs without black edges
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp') && webp.length > 64) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      return webp.length <= jpeg.length ? webp : jpeg;
    }
  } catch {
    // WebP unavailable in some WebViews; fall back to JPEG
  }
  return canvas.toDataURL('image/jpeg', quality);
}
