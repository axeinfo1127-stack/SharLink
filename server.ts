import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const MAX_HTML_BYTES = 1024 * 1024; // 1 MB
const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024; // 2.5 MB
const FETCH_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 5;

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIPv4(mapped);
  }
  return false;
}

function isBlockedIP(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  if (net.isIPv6(ip)) return isPrivateIPv6(ip);
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || rawUrl.length > 2048) {
    throw new Error('Invalid URL length');
  }
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported URL protocol');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local hosts are not allowed');
  }

  if (net.isIP(host)) {
    if (isBlockedIP(host)) {
      throw new Error('Private IP addresses are not allowed');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isBlockedIP(r.address))) {
    throw new Error('Resolved IP address is not allowed');
  }
  return parsed;
}

const DEFAULT_BOT_UA =
  'Mozilla/5.0 (compatible; LinkPreviewBot/1.0; +https://example.com)';
// WhatsApp UA returns direct scontent-*.fbcdn.net images instead of lookaside.fbsbx.com
const META_CRAWLER_UAS = [
  'WhatsApp/2.23.20.0 A',
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'Twitterbot/1.0',
];

function isHostMatch(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase();
  return host === domain || host.endsWith(`.${domain}`);
}

function isMetaOrSocialDomain(parsed: URL): boolean {
  const domains = [
    'facebook.com',
    'fb.watch',
    'fb.me',
    'fb.com',
    'instagram.com',
    'threads.net',
    'tiktok.com',
  ];
  return domains.some((d) => isHostMatch(parsed.hostname, d));
}

function isTrustedMetaImageUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    return (
      isHostMatch(u.hostname, 'fbcdn.net') ||
      isHostMatch(u.hostname, 'fbsbx.com') ||
      isHostMatch(u.hostname, 'cdninstagram.com')
    );
  } catch {
    return false;
  }
}

function unescapeJsonUrl(raw: string): string {
  return raw
    .replace(/\\\//g, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u0025/gi, '%')
    .replace(/\\u003d/gi, '=')
    .replace(/\\u003f/gi, '?')
    .replace(/&amp;/gi, '&');
}

function extractEmbeddedMetaThumbnail(html: string): string {
  const re =
    /"(?:preferred_thumbnail|thumbnailImage)"\s*:\s*\{[^}]{0,120}"uri"\s*:\s*"(https:[^"\\]*(?:\\.[^"\\]*)*)"/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const candidate = unescapeJsonUrl(match[1]);
    if (isTrustedMetaImageUrl(candidate)) {
      return candidate;
    }
  }
  return '';
}

function isGenericSocialTitle(title: string): boolean {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return true;
  const exactBlocked = [
    'facebook',
    'video',
    'reels',
    'فيسبوك',
    'instagram',
    'login • instagram',
    'error',
  ];
  if (exactBlocked.includes(normalized)) return true;
  const partialBlocked = [
    'log in to facebook',
    'log into facebook',
    'log in or sign up to view',
    'discover popular videos',
    'please visit facebook to explore',
    'watch reels on facebook',
    'see posts, photos and more',
    'explore the things you love',
    'تسجيل الدخول إلى فيسبوك',
    'يرجى زيارة فيسبوك لاستكشاف',
    'استكشاف مقاطع ريلز',
    'سجّل الدخول أو اشترك للعرض',
  ];
  return partialBlocked.some((phrase) => normalized.includes(phrase));
}

async function safeFetchWithRedirects(
  initialUrl: string,
  acceptHeader: string,
  userAgent: string = DEFAULT_BOT_UA
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    const response = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': userAgent,
        Accept: acceptHeader,
        'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirect without location');
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    return { response, finalUrl: safeUrl.toString() };
  }
  throw new Error('Too many redirects');
}

async function readBoundedBytes(response: Response, maxBytes: number): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) {
    return Buffer.alloc(0);
  }
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Response exceeded size limit');
      }
      chunks.push(Buffer.from(value));
    }
  }
  return Buffer.concat(chunks);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (full, hex: string) => {
      const code = parseInt(hex, 16);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    })
    .replace(/&#(\d+);/g, (full, dec: string) => {
      const code = parseInt(dec, 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    });
}

function extractAttr(tag: string, attrName: string): string {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  if (!m) return '';
  return m[1] ?? m[2] ?? m[3] ?? '';
}

function extractMetaContent(html: string, keys: string[]): string {
  const wanted = new Set(keys.map((k) => k.toLowerCase()));
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const key = (extractAttr(tag, 'property') || extractAttr(tag, 'name')).toLowerCase().trim();
    if (!key || !wanted.has(key)) continue;
    const content = extractAttr(tag, 'content').trim();
    if (content) {
      return decodeHtmlEntities(content);
    }
  }
  return '';
}

function extractImageSrcLink(html: string): string {
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const rel = extractAttr(tag, 'rel').toLowerCase();
    if (rel.split(/\s+/).includes('image_src')) {
      const href = extractAttr(tag, 'href').trim();
      if (href) return decodeHtmlEntities(href);
    }
  }
  return '';
}

function extractHtmlTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeHtmlEntities(m[1].replace(/\s+/g, ' ').trim()) : '';
}

function extractPreviewFromHtml(
  html: string,
  finalUrl: string,
  isSocial: boolean
): { title: string; imageUrl: string } {
  let title =
    extractMetaContent(html, ['og:title', 'twitter:title']) ||
    extractHtmlTitle(html);

  if (isSocial && isGenericSocialTitle(title)) {
    const desc = extractMetaContent(html, ['og:description', 'twitter:description', 'description']);
    if (desc && !isGenericSocialTitle(desc)) {
      title = desc.length > 120 ? `${desc.slice(0, 117).trim()}...` : desc;
    } else {
      title = '';
    }
  }

  let rawImg =
    extractMetaContent(html, [
      'og:image:secure_url',
      'og:image:url',
      'og:image',
      'twitter:image:src',
      'twitter:image',
    ]) || extractImageSrcLink(html);

  if (!rawImg && isSocial) {
    rawImg = extractEmbeddedMetaThumbnail(html);
  }

  let imageUrl = '';
  if (rawImg) {
    try {
      const resolved = new URL(rawImg, finalUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        imageUrl = resolved.toString();
      }
    } catch {
      imageUrl = '';
    }
  }
  return { title, imageUrl };
}

function extractYouTubeVideoId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = parsed.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      ['shorts', 'embed', 'live', 'v'].includes(segments[0]) &&
      /^[a-zA-Z0-9_-]{6,20}$/.test(segments[1])
    ) {
      return segments[1];
    }
  }
  return null;
}

async function fetchImageAsDataUrl(
  imageUrl: string,
  userAgent: string = DEFAULT_BOT_UA
): Promise<string> {
  const { response } = await safeFetchWithRedirects(
    imageUrl,
    'image/jpeg,image/png,image/webp,image/*;q=0.8',
    userAgent
  );
  if (!response.ok) return '';
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!contentType.startsWith('image/')) return '';
  const buffer = await readBoundedBytes(response, MAX_IMAGE_BYTES);
  if (!buffer.length) return '';
  return `data:${contentType};base64,${buffer.toString('base64')}`;
}

async function startServer() {
  const app = express();
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/link-preview', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter' });
      return;
    }

    try {
      const safeParsed = await assertSafeExternalUrl(rawUrl);
      const ytId = extractYouTubeVideoId(safeParsed);
      const isSocial = isMetaOrSocialDomain(safeParsed);

      let title = '';
      const imageCandidates: Array<{ url: string; ua: string }> = [];

      if (ytId) {
        try {
          const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
            `https://www.youtube.com/watch?v=${ytId}`
          )}&format=json`;
          const oembedRes = await fetch(oembedUrl, {
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          });
          if (oembedRes.ok) {
            const oembed = (await oembedRes.json()) as {
              title?: string;
              thumbnail_url?: string;
            };
            if (oembed.title) title = oembed.title.trim();
            if (oembed.thumbnail_url) {
              imageCandidates.push({ url: oembed.thumbnail_url.trim(), ua: DEFAULT_BOT_UA });
            }
          }
        } catch {
          // Fall back to standard YouTube thumbnail URL
        }
        imageCandidates.push({
          url: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
          ua: DEFAULT_BOT_UA,
        });
      } else {
        const userAgents = isSocial ? META_CRAWLER_UAS : [DEFAULT_BOT_UA, META_CRAWLER_UAS[0]];
        for (const ua of userAgents) {
          try {
            const { response, finalUrl } = await safeFetchWithRedirects(
              safeParsed.toString(),
              'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              ua
            );
            const contentType = (response.headers.get('content-type') || '').toLowerCase();
            if (response.ok && contentType.startsWith('image/')) {
              const imgBuf = await readBoundedBytes(response, MAX_IMAGE_BYTES);
              if (imgBuf.length > 0) {
                const cleanMime = contentType.split(';')[0].trim();
                const segments = new URL(finalUrl).pathname.split('/').filter(Boolean);
                const last = segments[segments.length - 1] || '';
                const guessedTitle = decodeURIComponent(last)
                  .replace(/\.(?:jpe?g|png|webp|gif|avif|bmp|svg)$/i, '')
                  .replace(/[-_]+/g, ' ')
                  .trim();
                res.json({
                  title:
                    guessedTitle && guessedTitle.length >= 2 && guessedTitle.length <= 80
                      ? guessedTitle
                      : new URL(finalUrl).hostname.replace(/^www\./, ''),
                  thumbnailDataUrl: `data:${cleanMime};base64,${imgBuf.toString('base64')}`,
                  isImage: true,
                });
                return;
              }
            }
            if (
              response.ok &&
              (contentType.includes('text/html') || contentType.includes('application/xhtml'))
            ) {
              const htmlBuf = await readBoundedBytes(response, MAX_HTML_BYTES);
              const html = htmlBuf.toString('utf8');
              const extracted = extractPreviewFromHtml(html, finalUrl, isSocial);
              if (!title && extracted.title) title = extracted.title;
              if (extracted.imageUrl) {
                const candidate = { url: extracted.imageUrl, ua };
                if (!extracted.imageUrl.toLowerCase().includes('lookaside.fbsbx.com')) {
                  imageCandidates.unshift(candidate);
                } else {
                  imageCandidates.push(candidate);
                }
              }
            }
          } catch {
            // Try next crawler User-Agent
          }
          const hasDirectImage = imageCandidates.some(
            (c) => !c.url.toLowerCase().includes('lookaside.fbsbx.com')
          );
          if (hasDirectImage && title) break;
          if (hasDirectImage && !isSocial) break;
        }
      }

      let thumbnailDataUrl = '';
      const seenImages = new Set<string>();
      for (const candidate of imageCandidates) {
        if (seenImages.has(candidate.url)) continue;
        seenImages.add(candidate.url);
        try {
          const dataUrl = await fetchImageAsDataUrl(candidate.url, candidate.ua);
          if (dataUrl) {
            thumbnailDataUrl = dataUrl;
            break;
          }
        } catch {
          // Try next image candidate
        }
      }

      res.json({
        title,
        thumbnailDataUrl,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to fetch link preview';
      res.status(400).json({ error: message, title: '', thumbnailDataUrl: '' });
    }
  });

  app.get('/api/video-source', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter', streams: [] });
      return;
    }

    try {
      const safeParsed = await assertSafeExternalUrl(rawUrl);
      const isSocial = isMetaOrSocialDomain(safeParsed);
      const userAgents = isSocial ? META_CRAWLER_UAS : [DEFAULT_BOT_UA];

      let resolvedFinalUrl = safeParsed.toString();
      const streamMap = new Map<string, { label: string; quality: number; url: string }>();

      const addStream = (rawCandidate: string, label: string, quality: number) => {
        if (!rawCandidate) return;
        const cleaned = unescapeJsonUrl(rawCandidate).trim();
        try {
          const parsedCandidate = new URL(cleaned);
          if (parsedCandidate.protocol !== 'http:' && parsedCandidate.protocol !== 'https:') return;
          if (net.isIP(parsedCandidate.hostname) && isBlockedIP(parsedCandidate.hostname)) return;
          if (!streamMap.has(cleaned)) {
            streamMap.set(cleaned, { label, quality, url: cleaned });
          }
        } catch {
          // Skip invalid candidate URL
        }
      };

      for (const ua of userAgents) {
        try {
          const { response, finalUrl } = await safeFetchWithRedirects(
            safeParsed.toString(),
            'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            ua
          );
          if (finalUrl) resolvedFinalUrl = finalUrl;
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (contentType.startsWith('video/') || contentType.includes('mpegurl')) {
            addStream(finalUrl, contentType.includes('mpegurl') ? 'HLS' : 'Original', 720);
            break;
          }
          if (
            response.ok &&
            (contentType.includes('text/html') || contentType.includes('application/xhtml'))
          ) {
            const htmlBuf = await readBoundedBytes(response, MAX_HTML_BYTES);
            const html = htmlBuf.toString('utf8');

            // Extract Meta/Facebook direct HD & SD video URLs if publicly exposed
            const hdMatch =
              html.match(/"(?:playable_url_quality_hd|browser_native_hd_url|hd_src(?:_no_ratelimit)?)"\s*:\s*"(https:[^"\\]*(?:\\.[^"\\]*)*)"/i);
            if (hdMatch?.[1]) addStream(hdMatch[1], 'HD', 720);

            const sdMatch =
              html.match(/"(?:playable_url|browser_native_sd_url|sd_src(?:_no_ratelimit)?)"\s*:\s*"(https:[^"\\]*(?:\\.[^"\\]*)*)"/i);
            if (sdMatch?.[1]) addStream(sdMatch[1], 'SD', 480);

            // Standard og:video meta tag when pointing directly to a playable file/stream
            const ogVideoRe =
              /<meta[^>]+(?:property|name)=["'](?:og:video:secure_url|og:video:url|og:video)["'][^>]+content=["']([^"']+)["'][^>]*>/gi;
            let ogMatch: RegExpExecArray | null;
            while ((ogMatch = ogVideoRe.exec(html)) !== null) {
              const candidate = decodeHtmlEntities(ogMatch[1]);
              if (/\.(mp4|m4v|webm|m3u8|mov|ogv)(\?|$)/i.test(candidate)) {
                addStream(candidate, candidate.toLowerCase().includes('.m3u8') ? 'HLS' : 'HD', 720);
              }
            }
          }
          if (streamMap.size > 0) break;
        } catch {
          // Try next UA
        }
      }

      const streams = Array.from(streamMap.values()).sort((a, b) => b.quality - a.quality);
      let embedUrl: string | undefined;

      try {
        const finalParsed = new URL(resolvedFinalUrl);
        const fHost = finalParsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
        if (fHost === 'tiktok.com' || fHost.endsWith('.tiktok.com')) {
          const id = finalParsed.pathname.match(/\/video\/(\d{6,24})/)?.[1];
          if (id) embedUrl = `https://www.tiktok.com/embed/v2/${id}`;
        } else if (fHost === 'facebook.com' || fHost.endsWith('.facebook.com') || fHost === 'fb.watch') {
          embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
            resolvedFinalUrl
          )}&show_text=0&autoplay=1`;
        }
      } catch {
        // Ignore URL parse error
      }

      res.json({ streams, finalUrl: resolvedFinalUrl, embedUrl });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to resolve video source';
      res.status(400).json({ error: message, streams: [] });
    }
  });

  app.get('/api/youtube-playlist', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter', items: [] });
      return;
    }

    let listId = '';
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
      if (
        host !== 'youtube.com' &&
        !host.endsWith('.youtube.com') &&
        host !== 'youtu.be' &&
        host !== 'youtube-nocookie.com'
      ) {
        res.status(400).json({ error: 'Not a YouTube URL', items: [] });
        return;
      }
      listId = (parsed.searchParams.get('list') || '').trim();
    } catch {
      res.status(400).json({ error: 'Invalid URL', items: [] });
      return;
    }

    if (!/^[a-zA-Z0-9_-]{10,80}$/.test(listId) || ['WL', 'LL', 'HL', 'LM'].includes(listId)) {
      res.status(400).json({ error: 'Invalid or private playlist ID', items: [] });
      return;
    }

    const extractBalancedJson = (source: string, marker: string): string | null => {
      const idx = source.indexOf(marker);
      if (idx === -1) return null;
      const start = source.indexOf('{', idx + marker.length - 1);
      if (start === -1) return null;
      let depth = 0;
      let inStr = false;
      let escaped = false;
      for (let i = start; i < source.length; i += 1) {
        const ch = source[i];
        if (inStr) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inStr = false;
          }
          continue;
        }
        if (ch === '"') {
          inStr = true;
        } else if (ch === '{') {
          depth += 1;
        } else if (ch === '}') {
          depth -= 1;
          if (depth === 0) {
            return source.slice(start, i + 1);
          }
        }
      }
      return null;
    };

    const toLatinDigits = (input: string): string =>
      input
        .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

    try {
      const targetUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}&hl=ar`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14000);
      let html = '';
      try {
        const resp = await fetch(targetUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
            'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            Cookie:
              'CONSENT=YES+cb.20210328-17-p0.en+FX+917; SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg;',
          },
        });
        if (!resp.ok) {
          res.status(502).json({ error: `YouTube returned ${resp.status}`, items: [] });
          return;
        }
        const buf = await readBoundedBytes(resp, 16 * 1024 * 1024);
        html = buf.toString('utf8');
      } finally {
        clearTimeout(timeout);
      }

      let playlistTitle = '';
      const seenIds = new Set<string>();
      const items: Array<{
        videoId: string;
        url: string;
        title: string;
        thumbnailUrl: string;
        duration?: string;
      }> = [];

      const readText = (node: unknown): string => {
        if (!node || typeof node !== 'object') return '';
        const obj = node as Record<string, unknown>;
        if (typeof obj.simpleText === 'string' && obj.simpleText.trim()) {
          return obj.simpleText.trim();
        }
        if (Array.isArray(obj.runs)) {
          const joined = obj.runs
            .map((r) => (r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string'
              ? (r as Record<string, unknown>).text
              : ''))
            .join('')
            .trim();
          if (joined) return joined;
        }
        return '';
      };

      const addVideo = (videoId: string, title: string, duration?: string) => {
        if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return;
        if (seenIds.has(videoId)) return;
        const cleanTitle = toLatinDigits(decodeHtmlEntities(title).replace(/\s+/g, ' ').trim());
        if (!cleanTitle) return;
        seenIds.add(videoId);
        const cleanDur = duration ? toLatinDigits(duration.trim()) : '';
        items.push({
          videoId,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          title: cleanTitle,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          ...(cleanDur ? { duration: cleanDur } : {}),
        });
      };

      const extractContinuationToken = (node: unknown): string | null => {
        if (!node || typeof node !== 'object') return null;
        if (Array.isArray(node)) {
          for (const entry of node) {
            const found = extractContinuationToken(entry);
            if (found) return found;
          }
          return null;
        }
        const obj = node as Record<string, unknown>;
        const cir = obj.continuationItemRenderer as Record<string, unknown> | undefined;
        if (cir && typeof cir === 'object') {
          const ep = cir.continuationEndpoint as Record<string, unknown> | undefined;
          const cc = ep?.continuationCommand as Record<string, unknown> | undefined;
          if (typeof cc?.token === 'string' && cc.token.trim()) {
            return cc.token.trim();
          }
          const cec = ep?.commandExecutorCommand as Record<string, unknown> | undefined;
          if (Array.isArray(cec?.commands)) {
            for (const cmd of cec.commands) {
              if (cmd && typeof cmd === 'object') {
                const cmdCc = (cmd as Record<string, unknown>).continuationCommand as
                  | Record<string, unknown>
                  | undefined;
                if (typeof cmdCc?.token === 'string' && cmdCc.token.trim()) {
                  return cmdCc.token.trim();
                }
              }
            }
          }
        }
        for (const key of Object.keys(obj)) {
          const found = extractContinuationToken(obj[key]);
          if (found) return found;
        }
        return null;
      };

      const readLockupDuration = (lvm: Record<string, unknown>): string => {
        const contentImage = lvm.contentImage as Record<string, unknown> | undefined;
        const thumbVm = contentImage?.thumbnailViewModel as Record<string, unknown> | undefined;
        const overlays = Array.isArray(thumbVm?.overlays) ? thumbVm.overlays : [];
        for (const ov of overlays) {
          if (!ov || typeof ov !== 'object') continue;
          const bottom = (ov as Record<string, unknown>).thumbnailBottomOverlayViewModel as
            | Record<string, unknown>
            | undefined;
          const badges = Array.isArray(bottom?.badges) ? bottom.badges : [];
          for (const b of badges) {
            if (!b || typeof b !== 'object') continue;
            const badgeVm = (b as Record<string, unknown>).thumbnailBadgeViewModel as
              | Record<string, unknown>
              | undefined;
            if (typeof badgeVm?.text === 'string' && badgeVm.text.trim()) {
              return badgeVm.text.trim();
            }
          }
        }
        return '';
      };

      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          for (const entry of node) walk(entry);
          return;
        }
        const obj = node as Record<string, unknown>;
        if (!playlistTitle && obj.playlistHeaderRenderer && typeof obj.playlistHeaderRenderer === 'object') {
          const phr = obj.playlistHeaderRenderer as Record<string, unknown>;
          const t = readText(phr.title);
          if (t) playlistTitle = t;
        }
        if (!playlistTitle && obj.pageHeaderRenderer && typeof obj.pageHeaderRenderer === 'object') {
          const phr = obj.pageHeaderRenderer as Record<string, unknown>;
          if (typeof phr.pageTitle === 'string' && phr.pageTitle.trim()) {
            playlistTitle = phr.pageTitle.trim();
          }
        }
        if (obj.playlistVideoRenderer && typeof obj.playlistVideoRenderer === 'object') {
          const pvr = obj.playlistVideoRenderer as Record<string, unknown>;
          const vid = typeof pvr.videoId === 'string' ? pvr.videoId : '';
          const title = readText(pvr.title);
          const dur = readText(pvr.lengthText);
          if (vid && title) {
            addVideo(vid, title, dur || undefined);
          }
        }
        if (obj.playlistPanelVideoRenderer && typeof obj.playlistPanelVideoRenderer === 'object') {
          const ppvr = obj.playlistPanelVideoRenderer as Record<string, unknown>;
          const vid = typeof ppvr.videoId === 'string' ? ppvr.videoId : '';
          const title = readText(ppvr.title);
          const dur = readText(ppvr.lengthText);
          if (vid && title) {
            addVideo(vid, title, dur || undefined);
          }
        }
        if (obj.lockupViewModel && typeof obj.lockupViewModel === 'object') {
          const lvm = obj.lockupViewModel as Record<string, unknown>;
          const ctype = typeof lvm.contentType === 'string' ? lvm.contentType : '';
          if (!ctype || ctype === 'LOCKUP_CONTENT_TYPE_VIDEO') {
            const vid = typeof lvm.contentId === 'string' ? lvm.contentId.trim() : '';
            const meta = lvm.metadata as Record<string, unknown> | undefined;
            const lvmMeta = meta?.lockupMetadataViewModel as Record<string, unknown> | undefined;
            const titleObj = lvmMeta?.title as Record<string, unknown> | undefined;
            const title =
              typeof titleObj?.content === 'string' ? titleObj.content.trim() : readText(titleObj);
            const dur = readLockupDuration(lvm);
            if (vid && title) {
              addVideo(vid, title, dur || undefined);
            }
          }
        }
        for (const key of Object.keys(obj)) {
          walk(obj[key]);
        }
      };

      const jsonText =
        extractBalancedJson(html, 'var ytInitialData = ') ||
        extractBalancedJson(html, 'var ytInitialData=') ||
        extractBalancedJson(html, 'window["ytInitialData"] = ') ||
        extractBalancedJson(html, "window['ytInitialData'] = ");

      let nextToken: string | null = null;
      const seenTokens = new Set<string>();

      if (jsonText) {
        try {
          const data = JSON.parse(jsonText) as Record<string, unknown>;
          const metadata = data.metadata as Record<string, unknown> | undefined;
          const pmr = metadata?.playlistMetadataRenderer as Record<string, unknown> | undefined;
          if (typeof pmr?.title === 'string') {
            playlistTitle = pmr.title.trim();
          }
          walk(data);
          nextToken = extractContinuationToken(data);
        } catch {
          // Fall back to regex extraction below
        }
      }

      // Fetch additional pages for large playlists (>100 videos) via YouTube InnerTube browse API
      const apiKeyMatch = html.match(/"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/);
      const clientVerMatch = html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/);
      const innertubeKey = apiKeyMatch?.[1] || '';
      const clientVersion = clientVerMatch?.[1] || '2.20240501.00.00';

      if (innertubeKey && nextToken) {
        let pagesFetched = 0;
        while (nextToken && pagesFetched < 100 && !seenTokens.has(nextToken)) {
          seenTokens.add(nextToken);
          pagesFetched += 1;
          const pageController = new AbortController();
          const pageTimeout = setTimeout(() => pageController.abort(), 8000);
          try {
            const pageResp = await fetch(
              `https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(innertubeKey)}`,
              {
                method: 'POST',
                signal: pageController.signal,
                headers: {
                  'Content-Type': 'application/json',
                  'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                  'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
                  Origin: 'https://www.youtube.com',
                  Referer: targetUrl,
                },
                body: JSON.stringify({
                  context: {
                    client: {
                      clientName: 'WEB',
                      clientVersion,
                      hl: 'ar',
                    },
                  },
                  continuation: nextToken,
                }),
              }
            );
            if (!pageResp.ok) break;
            const pageBuf = await readBoundedBytes(pageResp, 6 * 1024 * 1024);
            const pageJson = JSON.parse(pageBuf.toString('utf8')) as Record<string, unknown>;
            const beforeCount = items.length;
            walk(pageJson);
            if (items.length === beforeCount) break;
            nextToken = extractContinuationToken(pageJson);
          } catch {
            break;
          } finally {
            clearTimeout(pageTimeout);
          }
        }
      }

      if (!playlistTitle) {
        const ogTitle = extractMetaContent(html, ['og:title', 'twitter:title']);
        if (ogTitle) {
          playlistTitle = ogTitle.replace(/\s*[-–|]\s*YouTube\s*$/i, '').trim();
        }
      }

      if (items.length === 0) {
        const re =
          /"playlistVideoRenderer"\s*:\s*\{\s*"videoId"\s*:\s*"([a-zA-Z0-9_-]{6,20})"[\s\S]{0,1200}?"title"\s*:\s*\{\s*(?:"runs"\s*:\s*\[\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\])*)"|"simpleText"\s*:\s*"((?:\\.|[^"\\])*)")/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(html)) !== null) {
          const vid = m[1];
          const rawTitle = m[2] || m[3] || '';
          try {
            const unescaped = JSON.parse(`"${rawTitle}"`) as string;
            addVideo(vid, unescaped);
          } catch {
            addVideo(vid, rawTitle);
          }
        }
      }

      if (items.length === 0) {
        // Fallback: public YouTube Atom/RSS feed (immune to consent walls & JS layout shifts)
        const rssController = new AbortController();
        const rssTimeout = setTimeout(() => rssController.abort(), 8000);
        try {
          const rssResp = await fetch(
            `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(listId)}`,
            {
              signal: rssController.signal,
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
              },
            }
          );
          if (rssResp.ok) {
            const rssBuf = await readBoundedBytes(rssResp, 2 * 1024 * 1024);
            const xml = rssBuf.toString('utf8');
            if (!playlistTitle) {
              const feedTitle = xml.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/i)?.[1];
              if (feedTitle) playlistTitle = decodeHtmlEntities(feedTitle).trim();
            }
            const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
            let em: RegExpExecArray | null;
            while ((em = entryRe.exec(xml)) !== null) {
              const block = em[1];
              const vid = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1]?.trim() || '';
              const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '';
              if (vid && titleRaw) {
                addVideo(vid, titleRaw);
              }
            }
          }
        } catch {
          // Ignore RSS fallback errors
        } finally {
          clearTimeout(rssTimeout);
        }
      }

      if (items.length === 0) {
        res.status(404).json({
          playlistId: listId,
          title: playlistTitle,
          items: [],
          error: 'empty_or_private',
        });
        return;
      }

      res.json({
        playlistId: listId,
        title: playlistTitle || 'YouTube Playlist',
        items,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch playlist';
      res.status(502).json({ error: message, items: [] });
    }
  });

  const MAX_CHECK_BATCH = 30;
  const CHECK_TIMEOUT_MS = 7000;
  const CHECK_MAX_REDIRECTS = 4;
  const CHECK_CONCURRENCY = 5;
  const CHECK_UA =
    'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

  type LinkCheckOutcome = {
    url: string;
    status: 'ok' | 'broken' | 'blocked' | 'skipped';
    code?: number;
    reason?: 'timeout' | 'unreachable' | 'invalid' | 'too_many_redirects' | 'blocked';
  };

  async function requestWithValidatedRedirects(
    initialUrl: string,
    method: 'HEAD' | 'GET'
  ): Promise<{ ok: true; statusCode: number } | { ok: false; outcome: LinkCheckOutcome }> {
    let currentUrl = initialUrl;
    for (let hop = 0; hop <= CHECK_MAX_REDIRECTS; hop++) {
      let safeUrl: URL;
      try {
        safeUrl = await assertSafeExternalUrl(currentUrl);
      } catch {
        return {
          ok: false,
          outcome: { url: initialUrl, status: 'skipped', reason: 'invalid' },
        };
      }

      let res: Response;
      try {
        res = await fetch(safeUrl.toString(), {
          method,
          redirect: 'manual',
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
          headers: {
            'User-Agent': CHECK_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
        });
      } catch (err) {
        const isTimeout =
          err instanceof Error &&
          (err.name === 'TimeoutError' || err.name === 'AbortError');
        return {
          ok: false,
          outcome: isTimeout
            ? { url: initialUrl, status: 'blocked', reason: 'timeout' }
            : { url: initialUrl, status: 'broken', reason: 'unreachable' },
        };
      }

      // Immediately release body so we never buffer remote content.
      try {
        await res.body?.cancel();
      } catch {
        // Ignore cancel errors
      }

      const code = res.status;
      if (code >= 300 && code < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return { ok: true, statusCode: code };
        }
        try {
          currentUrl = new URL(location, safeUrl).toString();
        } catch {
          return {
            ok: false,
            outcome: { url: initialUrl, status: 'broken', code, reason: 'invalid' },
          };
        }
        continue;
      }

      return { ok: true, statusCode: code };
    }

    return {
      ok: false,
      outcome: { url: initialUrl, status: 'blocked', reason: 'too_many_redirects' },
    };
  }

  function classifyHttpStatus(url: string, code: number): LinkCheckOutcome {
    if (code >= 200 && code < 400) {
      return { url, status: 'ok', code };
    }
    if (code === 404 || code === 410 || code >= 500) {
      return { url, status: 'broken', code };
    }
    if (code === 401 || code === 403 || code === 405 || code === 408 || code === 429) {
      return { url, status: 'blocked', code, reason: 'blocked' };
    }
    return { url, status: 'broken', code };
  }

  async function checkSingleExternalUrl(rawUrl: string): Promise<LinkCheckOutcome> {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      return { url: rawUrl, status: 'skipped', reason: 'invalid' };
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return { url: trimmed, status: 'broken', reason: 'invalid' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: trimmed, status: 'skipped', reason: 'invalid' };
    }

    const headRes = await requestWithValidatedRedirects(trimmed, 'HEAD');
    if (!headRes.ok) {
      // Retry with GET only if HEAD failed with unreachable (some servers reset HEAD connections)
      if (headRes.outcome.reason === 'unreachable') {
        const getRetry = await requestWithValidatedRedirects(trimmed, 'GET');
        if (!getRetry.ok) return getRetry.outcome;
        return classifyHttpStatus(trimmed, getRetry.statusCode);
      }
      return headRes.outcome;
    }

    const code = headRes.statusCode;
    if (code === 400 || code === 403 || code === 404 || code === 405 || code === 501) {
      const getRes = await requestWithValidatedRedirects(trimmed, 'GET');
      if (!getRes.ok) return getRes.outcome;
      return classifyHttpStatus(trimmed, getRes.statusCode);
    }

    return classifyHttpStatus(trimmed, code);
  }

  app.post('/api/check-links', async (req, res) => {
    const body = req.body as { urls?: unknown } | undefined;
    if (!Array.isArray(body?.urls)) {
      res.status(400).json({ error: 'urls array is required', results: [] });
      return;
    }

    const rawList = body.urls
      .filter((u): u is string => typeof u === 'string')
      .slice(0, MAX_CHECK_BATCH);

    const results: LinkCheckOutcome[] = new Array(rawList.length);
    let cursor = 0;

    async function worker() {
      while (cursor < rawList.length) {
        const idx = cursor++;
        results[idx] = await checkSingleExternalUrl(rawList[idx]);
      }
    }

    const workers = Array.from(
      { length: Math.min(CHECK_CONCURRENCY, rawList.length) },
      () => worker()
    );
    await Promise.all(workers);

    res.json({ results });
  });

  // Fallback handler if POST /share-target arrives before Service Worker activation
  app.post('/share-target', (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const params = new URLSearchParams();
    if (typeof body?.title === 'string' && body.title) params.set('title', body.title);
    if (typeof body?.text === 'string' && body.text) params.set('text', body.text);
    if (typeof body?.url === 'string' && body.url) params.set('url', body.url);
    res.redirect(303, `/?${params.toString()}`);
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        watch: hmrDisabled ? null : {},
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`shareLink server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
