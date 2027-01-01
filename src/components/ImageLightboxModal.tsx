import { useState } from 'react';
import { Check, Copy, ExternalLink, Image as ImageIcon, X } from 'lucide-react';
import { extractDomain } from '../lib/db';
import { useI18n } from '../lib/i18n';
import { estimateDataUrlBytes, formatCompactKB, isLocalImageUrl, isPhonePath } from '../lib/imageThumb';
import type { LinkItem } from '../types';

interface ImageLightboxModalProps {
  link: LinkItem | null;
  onClose: () => void;
}

export function ImageLightboxModal({ link, onClose }: ImageLightboxModalProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  if (!link) return null;

  const hasWebUrl =
    /^https?:\/\//i.test(link.url.trim()) &&
    !isLocalImageUrl(link.url) &&
    !isPhonePath(link.url);

  const galleryUri =
    link.localImageUri || (isPhonePath(link.url) ? link.url : '');
  const canOpenInGallery =
    !hasWebUrl &&
    Boolean(galleryUri) &&
    typeof window !== 'undefined' &&
    typeof window.ShareLinkNative?.openLocalImage === 'function';

  const sizeLabel = link.img?.startsWith('data:')
    ? formatCompactKB(estimateDataUrlBytes(link.img))
    : '';

  const handleCopy = async () => {
    if (!hasWebUrl) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-between p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={link.title}
    >
      <div className="w-full max-w-2xl flex items-center justify-between gap-3">
        <div className="min-w-0 text-white">
          <h3 className="text-[15px] font-semibold truncate">{link.title}</h3>
          <p className="text-[12px] text-white/70 truncate font-mono-ltr">
            {hasWebUrl ? extractDomain(link.url) : t.phoneImageLabel}
            {sizeLabel ? ` · ${sizeLabel}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 w-full max-w-2xl flex flex-col items-center justify-center gap-3 py-4 overflow-hidden">
        {link.img ? (
          <img
            src={link.img}
            alt={link.title}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[68vh] rounded-2xl object-contain shadow-2xl"
          />
        ) : (
          <div className="w-40 h-40 rounded-3xl bg-white/10 flex items-center justify-center text-white/60">
            <ImageIcon className="w-12 h-12" />
          </div>
        )}
        <p className="text-[12px] text-white/65 text-center">{t.compactThumbNote}</p>
      </div>

      <div className="w-full max-w-sm flex items-center gap-2.5 pb-[env(safe-area-inset-bottom)]">
        {hasWebUrl ? (
          <>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? t.linkCopied : t.copyLink}</span>
            </button>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-h-[44px] px-4 rounded-full th-cta text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="truncate">{t.imagePreviewOpenOriginal}</span>
            </a>
          </>
        ) : canOpenInGallery ? (
          <>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
              <span>{t.close}</span>
            </button>
            <button
              type="button"
              onClick={() => window.ShareLinkNative?.openLocalImage?.(galleryUri)}
              className="flex-1 min-h-[44px] px-4 rounded-full th-cta text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="truncate">{t.openInGalleryBtn}</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
            <span>{t.close}</span>
          </button>
        )}
      </div>
    </div>
  );
}
