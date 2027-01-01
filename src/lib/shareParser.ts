import { isPhonePath } from './imageThumb';
import type { Folder } from '../types';

export interface ParsedShare {
  url: string;
  title: string;
  note: string;
}

const URL_REGEX = /https?:\/\/[^\s<>"'`]+/i;

export function parseSharedPayload(input: {
  title?: string | null;
  text?: string | null;
  url?: string | null;
}): ParsedShare {
  const rawTitle = (input.title || '').trim();
  const rawText = (input.text || '').trim();
  const rawUrl = (input.url || '').trim();

  const safeTitle = isPhonePath(rawTitle) ? '' : rawTitle;
  const safeText = isPhonePath(rawText) ? '' : rawText;

  let extractedUrl = '';
  if (rawUrl && URL_REGEX.test(rawUrl)) {
    extractedUrl = rawUrl.match(URL_REGEX)?.[0] || '';
  } else if (safeText && URL_REGEX.test(safeText)) {
    extractedUrl = safeText.match(URL_REGEX)?.[0] || '';
  } else if (safeTitle && URL_REGEX.test(safeTitle)) {
    extractedUrl = safeTitle.match(URL_REGEX)?.[0] || '';
  }

  // Strip trailing punctuation often appended by messaging apps
  extractedUrl = extractedUrl.replace(/[),.;]+$/, '');

  const cleanedText = extractedUrl
    ? safeText.replace(extractedUrl, '').replace(/\s+/g, ' ').trim()
    : safeText;

  const cleanedTitle =
    safeTitle && safeTitle !== extractedUrl
      ? safeTitle
      : cleanedText || '';

  let finalTitle = cleanedTitle;
  let finalNote = '';

  if (safeTitle && safeTitle !== extractedUrl && cleanedText && cleanedText !== safeTitle) {
    finalNote = cleanedText;
  }

  if (!finalTitle && extractedUrl) {
    try {
      finalTitle = new URL(extractedUrl).hostname.replace(/^www\./, '');
    } catch {
      finalTitle = extractedUrl;
    }
  }

  return {
    url: extractedUrl,
    title: finalTitle,
    note: finalNote,
  };
}

const KEYWORD_HINTS: Array<{ keywords: string[]; folderTokens: string[] }> = [
  {
    keywords: ['اسباني', 'إسباني', 'اسبانيا', 'espagnol', 'espanol', 'spanish', 'hola'],
    folderTokens: ['espagnol', 'espan', 'esp'],
  },
  {
    keywords: ['cablage', 'réseau', 'reseau', 'network', 'rj45', 'كابل', 'شبك', 'راوتر', 'caméra', 'camera'],
    folderTokens: ['cablage', 'net'],
  },
  {
    keywords: ['electric', 'électricité', 'electricite', 'كهرباء', 'كهربائ', 'قواطع', 'سلك'],
    folderTokens: ['electric', 'elec'],
  },
  {
    keywords: ['anglais', 'english', 'انجليز', 'إنجليز', 'انكليز'],
    folderTokens: ['anglais', 'ang'],
  },
  {
    keywords: ['placo', 'plâtre', 'platre', 'جبس', 'بلاكو'],
    folderTokens: ['placo'],
  },
  {
    keywords: ['soudure', 'sedoure', 'لحام', 'حداد'],
    folderTokens: ['sedoure', 'soudure'],
  },
  {
    keywords: ['france', 'français', 'francais', 'فرنسا', 'فرنسي'],
    folderTokens: ['france'],
  },
];

export function suggestFolderId(
  title: string,
  url: string,
  folders: Folder[]
): string | null {
  const haystack = `${title} ${url}`.toLowerCase();
  for (const hint of KEYWORD_HINTS) {
    if (hint.keywords.some((kw) => haystack.includes(kw))) {
      const match = folders.find((f) => {
        const fname = f.name.toLowerCase();
        const fid = f.id.toLowerCase();
        return hint.folderTokens.some((tok) => fname.includes(tok) || fid.includes(tok));
      });
      if (match) return match.id;
    }
  }
  return null;
}
