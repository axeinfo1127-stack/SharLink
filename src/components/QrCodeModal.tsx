import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { extractDomain } from '../lib/db';
import { useI18n } from '../lib/i18n';
import type { LinkItem } from '../types';

interface QrCodeModalProps {
  link: LinkItem | null;
  onClose: () => void;
}

export function QrCodeModal({ link, onClose }: QrCodeModalProps) {
  const { t, dir } = useI18n();
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!link?.url) {
      setDataUrl('');
      return;
    }
    let cancelled = false;
    setCopied(false);
    void QRCode.toDataURL(link.url, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [link?.url]);

  if (!link) return null;

  const domain = extractDomain(link.url);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const safeName = (link.title || domain || 'sharelink-qr')
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'sharelink-qr';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safeName}-qr.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      className="fixed inset-0 z-[70] th-overlay flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t.qrCodeTitle}
      dir={dir}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs th-sheet rounded-3xl overflow-hidden shadow-2xl border th-border p-4 space-y-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl th-accent-soft flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4 th-accent-text" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[14.5px] font-bold th-text truncate">{t.qrCodeTitle}</h3>
              <p className="text-[11.5px] th-muted truncate font-mono-ltr">{domain}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-2xl bg-white p-3.5 flex items-center justify-center border border-neutral-200 aspect-square mx-auto max-w-[240px]">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={link.title}
              className="w-full h-full object-contain rounded-lg select-none"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-neutral-100 animate-pulse" />
          )}
        </div>

        <div className="text-center space-y-0.5 px-1">
          <p className="text-[13px] font-semibold th-text line-clamp-2 leading-snug">
            {link.title}
          </p>
          <p className="text-[11.5px] th-muted leading-snug">{t.qrCodeDesc}</p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[40px] px-3 rounded-xl border th-border th-row th-text text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <Copy className="w-4 h-4 th-muted shrink-0" />
            )}
            <span className="truncate">{copied ? t.linkCopied : t.copyLink}</span>
          </button>
          <button
            type="button"
            disabled={!dataUrl}
            onClick={handleDownload}
            className="min-h-[40px] px-3 rounded-xl th-cta text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.qrDownloadBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
