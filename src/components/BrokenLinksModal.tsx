import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Link2Off,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { extractDomain } from '../lib/db';
import { useI18n, WesternDigits } from '../lib/i18n';
import {
  checkLinksBatch,
  isCheckableHttpUrl,
  type LinkCheckResult,
} from '../lib/linkChecker';
import type { Folder, LinkItem } from '../types';

interface BrokenLinksModalProps {
  isOpen: boolean;
  links: LinkItem[];
  folderMap: Record<string, Folder>;
  onClose: () => void;
  onMoveLinksToTrash: (linkIds: string[]) => Promise<void> | void;
}

export function BrokenLinksModal({
  isOpen,
  links,
  folderMap,
  onClose,
  onMoveLinksToTrash,
}: BrokenLinksModalProps) {
  const { t } = useI18n();
  const [checking, setChecking] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [resultsByUrl, setResultsByUrl] = useState<Record<string, LinkCheckResult>>({});
  const [activeTab, setActiveTab] = useState<'broken' | 'blocked'>('broken');
  const [deletingIds, setDeletingIds] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const { checkableLinks, skippedCount } = useMemo(() => {
    const checkable: LinkItem[] = [];
    let skipped = 0;
    for (const item of links) {
      if (isCheckableHttpUrl(item.url)) {
        checkable.push(item);
      } else {
        skipped += 1;
      }
    }
    return { checkableLinks: checkable, skippedCount: skipped };
  }, [links]);

  useEffect(() => {
    if (!isOpen && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setChecking(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const startCheck = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const urls = Array.from(new Set(checkableLinks.map((l) => l.url.trim()).filter(Boolean)));
    setResultsByUrl({});
    setHasRun(true);
    setActiveTab('broken');

    if (urls.length === 0) {
      setProgress({ done: 0, total: 0 });
      setChecking(false);
      return;
    }

    setChecking(true);
    setProgress({ done: 0, total: urls.length });

    await checkLinksBatch(urls, {
      signal: controller.signal,
      onBatchResult: (batch, done, total) => {
        setResultsByUrl((prev) => {
          const next = { ...prev };
          for (const entry of batch) {
            next[entry.url] = entry;
          }
          return next;
        });
        setProgress({ done, total });
      },
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
      setChecking(false);
    }
  };

  const stopCheck = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setChecking(false);
  };

  const brokenItems: Array<{ link: LinkItem; result: LinkCheckResult }> = [];
  const blockedItems: Array<{ link: LinkItem; result: LinkCheckResult }> = [];
  let okCount = 0;

  for (const link of checkableLinks) {
    const res = resultsByUrl[link.url.trim()];
    if (!res) continue;
    if (res.status === 'broken') brokenItems.push({ link, result: res });
    else if (res.status === 'blocked') blockedItems.push({ link, result: res });
    else if (res.status === 'ok') okCount += 1;
  }

  const displayTab =
    activeTab === 'broken' && brokenItems.length === 0 && blockedItems.length > 0
      ? 'blocked'
      : activeTab === 'blocked' && blockedItems.length === 0 && brokenItems.length > 0
        ? 'broken'
        : activeTab;

  const currentList = displayTab === 'broken' ? brokenItems : blockedItems;

  const formatReason = (res: LinkCheckResult): string => {
    if (typeof res.code === 'number') return t.statusHttp(res.code);
    if (res.reason === 'timeout') return t.statusTimeout;
    if (res.reason === 'too_many_redirects') return t.statusTooManyRedirects;
    if (res.reason === 'blocked') return t.statusBlocked;
    return t.statusUnreachable;
  };

  const handleMoveSingle = async (id: string) => {
    setDeletingIds(true);
    try {
      await onMoveLinksToTrash([id]);
    } finally {
      setDeletingIds(false);
    }
  };

  const handleMoveAllBroken = async () => {
    if (brokenItems.length === 0) return;
    setDeletingIds(true);
    try {
      await onMoveLinksToTrash(brokenItems.map((b) => b.link.id));
    } finally {
      setDeletingIds(false);
    }
  };

  const percent =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 th-overlay flex items-end justify-center px-3 pb-10 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCheck();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t.brokenLinksTitle}
    >
      <div className="w-full max-w-lg max-h-[86vh] flex flex-col th-card rounded-3xl shadow-2xl overflow-hidden border th-border">
        {/* Header */}
        <div className="px-5 py-4 border-b th-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl th-pill flex items-center justify-center shrink-0">
              <Link2Off className="w-4.5 h-4.5 text-rose-500" />
            </div>
            <h2 className="text-[17px] font-bold th-text truncate">{t.brokenLinksTitle}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCheck();
              onClose();
            }}
            aria-label={t.close}
            className="w-9 h-9 rounded-full th-pill inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          <p className="text-[13px] th-muted leading-relaxed">{t.brokenLinksDesc}</p>

          {skippedCount > 0 && (
            <p className="text-[12px] th-muted">
              <WesternDigits text={t.skippedLocalNote(skippedCount)} />
            </p>
          )}

          {/* Primary action row */}
          <div className="flex items-center gap-2">
            {checking ? (
              <button
                type="button"
                onClick={stopCheck}
                className="flex-1 min-h-[44px] px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{t.checkLinksStop}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={checkableLinks.length === 0}
                onClick={() => void startCheck()}
                className="flex-1 min-h-[44px] px-4 rounded-full th-cta text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{hasRun ? t.checkLinksRecheck : t.checkLinksStart}</span>
              </button>
            )}
          </div>

          {checkableLinks.length === 0 && (
            <div className="rounded-2xl th-pill p-4 text-center text-[13px] th-muted">
              {t.noExternalLinksToCheck}
            </div>
          )}

          {/* Progress bar */}
          {(checking || (hasRun && progress.total > 0)) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[12.5px] font-semibold th-text">
                <span className="inline-flex items-center gap-1.5">
                  {checking && <Loader2 className="w-3.5 h-3.5 animate-spin th-accent-text" />}
                  <WesternDigits text={t.checkLinksProgress(progress.done, progress.total)} />
                </span>
                <span className="tabular-nums th-muted">
                  <WesternDigits text={`${percent}%`} />
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden th-pill">
                <div
                  className="h-full rounded-full th-cta transition-all duration-300"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Summary counters */}
          {hasRun && progress.done > 0 && (
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl th-pill px-2 py-2.5 text-center">
                <div
                  className={`text-[16px] font-bold tabular-nums leading-tight ${
                    brokenItems.length > 0 ? 'text-rose-600' : 'th-text'
                  }`}
                >
                  <WesternDigits text={brokenItems.length} />
                </div>
                <div className="text-[11px] th-muted mt-0.5 truncate">{t.brokenCountLabel}</div>
              </div>
              <div className="rounded-2xl th-pill px-2 py-2.5 text-center">
                <div
                  className={`text-[16px] font-bold tabular-nums leading-tight ${
                    blockedItems.length > 0 ? 'text-amber-600' : 'th-text'
                  }`}
                >
                  <WesternDigits text={blockedItems.length} />
                </div>
                <div className="text-[11px] th-muted mt-0.5 truncate">{t.blockedCountLabel}</div>
              </div>
              <div className="rounded-2xl th-pill px-2 py-2.5 text-center">
                <div className="text-[16px] font-bold tabular-nums leading-tight text-emerald-600">
                  <WesternDigits text={okCount} />
                </div>
                <div className="text-[11px] th-muted mt-0.5 truncate">{t.okCountLabel}</div>
              </div>
            </div>
          )}

          {/* All good banner */}
          {!checking &&
            hasRun &&
            progress.done > 0 &&
            brokenItems.length === 0 &&
            blockedItems.length === 0 && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-3 text-[13px] font-medium flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.checkLinksAllGood}</span>
              </div>
            )}

          {/* Tabs + list */}
          {(brokenItems.length > 0 || blockedItems.length > 0) && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('broken')}
                  className={`flex-1 min-h-[38px] px-3 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    displayTab === 'broken'
                      ? 'bg-rose-600 text-white'
                      : 'th-pill th-text'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    <WesternDigits text={t.brokenTab(brokenItems.length)} />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('blocked')}
                  className={`flex-1 min-h-[38px] px-3 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    displayTab === 'blocked'
                      ? 'bg-amber-500 text-white'
                      : 'th-pill th-text'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    <WesternDigits text={t.blockedTab(blockedItems.length)} />
                  </span>
                </button>
              </div>

              {displayTab === 'broken' && brokenItems.length > 0 && (
                <button
                  type="button"
                  disabled={deletingIds || checking}
                  onClick={() => void handleMoveAllBroken()}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {deletingIds ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Trash2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    <WesternDigits text={t.deleteBrokenToTrashBtn(brokenItems.length)} />
                  </span>
                </button>
              )}

              <div className="space-y-2">
                {currentList.map(({ link, result }) => {
                  const domain = extractDomain(link.url);
                  const folderName = folderMap[link.folderId]?.name;
                  return (
                    <div
                      key={link.id}
                      className="rounded-2xl th-pill px-3.5 py-3 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-semibold th-text truncate">
                            {link.title || domain}
                          </div>
                          <div className="text-[11.5px] th-muted truncate mt-0.5">
                            {folderName ? `${folderName} · ${domain}` : domain}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                            result.status === 'broken'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <WesternDigits text={formatReason(result)} />
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={isCheckableHttpUrl(link.url) ? link.url : '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-h-[34px] px-2.5 rounded-xl th-card border th-border text-[12px] font-semibold th-text inline-flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{t.openLinkVerify}</span>
                        </a>
                        <button
                          type="button"
                          disabled={deletingIds}
                          onClick={() => void handleMoveSingle(link.id)}
                          className="min-h-[34px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.moveToTrashBtn}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
