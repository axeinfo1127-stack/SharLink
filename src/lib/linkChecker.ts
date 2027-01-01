export type LinkCheckStatus = 'ok' | 'broken' | 'blocked' | 'skipped';

export interface LinkCheckResult {
  url: string;
  status: LinkCheckStatus;
  code?: number;
  reason?: 'timeout' | 'unreachable' | 'invalid' | 'too_many_redirects' | 'blocked';
}

export function isCheckableHttpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

let linkCheckCounter = 0;

function checkSingleUrlNative(url: string): Promise<LinkCheckResult> {
  const nativeBridge = window.ShareLinkNative;
  if (!nativeBridge || typeof nativeBridge.checkLinkStatus !== 'function') {
    return Promise.resolve({ url, status: 'skipped', reason: 'invalid' });
  }

  return new Promise((resolve) => {
    if (!window.__SHARELINK_CHECK_CBS__) {
      window.__SHARELINK_CHECK_CBS__ = {};
    }
    if (!window.__resolveShareLinkCheck) {
      window.__resolveShareLinkCheck = (callbackId: string, jsonText: string) => {
        const cb = window.__SHARELINK_CHECK_CBS__?.[callbackId];
        if (!cb) return;
        delete window.__SHARELINK_CHECK_CBS__?.[callbackId];
        cb(jsonText);
      };
    }

    const cbId = `chk_${Date.now()}_${++linkCheckCounter}`;
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      delete window.__SHARELINK_CHECK_CBS__?.[cbId];
      resolve({ url, status: 'blocked', reason: 'timeout' });
    }, 15000);

    window.__SHARELINK_CHECK_CBS__[cbId] = (jsonText: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        const parsed = JSON.parse(jsonText) as Partial<LinkCheckResult>;
        const status: LinkCheckStatus =
          parsed.status === 'ok' ||
          parsed.status === 'broken' ||
          parsed.status === 'blocked' ||
          parsed.status === 'skipped'
            ? parsed.status
            : 'broken';
        resolve({
          url,
          status,
          code: typeof parsed.code === 'number' ? parsed.code : undefined,
          reason: parsed.reason,
        });
      } catch {
        resolve({ url, status: 'broken', reason: 'unreachable' });
      }
    };

    try {
      nativeBridge.checkLinkStatus?.(cbId, url);
    } catch {
      settled = true;
      window.clearTimeout(timer);
      delete window.__SHARELINK_CHECK_CBS__?.[cbId];
      resolve({ url, status: 'broken', reason: 'unreachable' });
    }
  });
}

export async function checkLinksBatch(
  urls: string[],
  options: {
    signal?: AbortSignal;
    onBatchResult?: (results: LinkCheckResult[], done: number, total: number) => void;
  } = {}
): Promise<Map<string, LinkCheckResult>> {
  const uniqueUrls = Array.from(new Set(urls.map((u) => u.trim()).filter(Boolean)));
  const outcomeMap = new Map<string, LinkCheckResult>();
  const total = uniqueUrls.length;
  let done = 0;

  if (total === 0) return outcomeMap;

  const hasNative =
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.checkLinkStatus === 'function';

  if (hasNative) {
    const concurrency = 4;
    let cursor = 0;

    async function worker() {
      while (cursor < uniqueUrls.length) {
        if (options.signal?.aborted) break;
        const url = uniqueUrls[cursor++];
        const res = await checkSingleUrlNative(url);
        if (options.signal?.aborted) break;
        outcomeMap.set(url, res);
        done += 1;
        options.onBatchResult?.([res], done, total);
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, uniqueUrls.length) }, () => worker())
    );
    return outcomeMap;
  }

  const chunkSize = 15;
  for (let i = 0; i < uniqueUrls.length; i += chunkSize) {
    if (options.signal?.aborted) break;
    const chunk = uniqueUrls.slice(i, i + chunkSize);
    try {
      const response = await fetch('/api/check-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: chunk }),
        signal: options.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as { results?: LinkCheckResult[] };
      const batch = Array.isArray(data.results) ? data.results : [];
      const normalized: LinkCheckResult[] = chunk.map((url, idx) => {
        const entry = batch[idx];
        if (!entry) {
          return { url, status: 'blocked', reason: 'unreachable' };
        }
        return {
          url,
          status: entry.status,
          code: entry.code,
          reason: entry.reason,
        };
      });
      for (const item of normalized) {
        outcomeMap.set(item.url, item);
      }
      done += normalized.length;
      options.onBatchResult?.(normalized, done, total);
    } catch (err) {
      if (options.signal?.aborted) break;
      const fallback: LinkCheckResult[] = chunk.map((url) => ({
        url,
        status: 'blocked',
        reason: err instanceof Error && err.name === 'AbortError' ? 'timeout' : 'unreachable',
      }));
      for (const item of fallback) {
        outcomeMap.set(item.url, item);
      }
      done += fallback.length;
      options.onBatchResult?.(fallback, done, total);
    }
  }

  return outcomeMap;
}
