export const MAX_TEXT_IMPORT_BYTES = 5 * 1024 * 1024; // 5MB safe limit for mobile browsers

export const TEXT_FILE_INPUT_ACCEPT =
  '.txt,.json,.md,text/plain,application/json,text/markdown';

export type DetectedTextEncoding = 'utf-8' | 'windows-1256';

export interface SafeReadTextFileResult {
  text: string;
  fileName: string;
  baseTitle: string;
  sizeBytes: number;
  wordCount: number;
  detectedEncoding: DetectedTextEncoding;
}

/**
 * Strips known text/report extensions and normalizes separators for clean default report titles.
 */
export function deriveCleanBaseTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.(txt|json|md|markdown)$/i, '').trim();
  const normalized = withoutExt.replace(/[_]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return normalized.length >= 2 ? normalized : 'تقرير مستورد';
}

/**
 * Fast, non-backtracking word counter safe for 100,000+ word files.
 */
export function countWordsFast(text: string): number {
  let inWord = false;
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const isSpace =
      code === 32 ||
      code === 10 ||
      code === 13 ||
      code === 9 ||
      code === 160;
    if (isSpace) {
      if (inWord) inWord = false;
    } else if (!inWord) {
      inWord = true;
      count += 1;
    }
  }
  return count;
}

/**
 * Decodes raw file bytes with strict UTF-8 validation first, falling back gracefully
 * to Arabic ANSI (windows-1256) so legacy Arabic .txt files never turn into mojibake.
 */
export function decodeTextBufferSafely(buffer: ArrayBuffer): {
  text: string;
  detectedEncoding: DetectedTextEncoding;
} {
  const bytes = new Uint8Array(buffer);
  let raw = '';
  let detectedEncoding: DetectedTextEncoding = 'utf-8';

  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      raw = new TextDecoder('windows-1256').decode(bytes);
      detectedEncoding = 'windows-1256';
    } catch {
      raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
  }

  // Strip UTF-8 BOM and normalize line endings
  const cleanText = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  return { text: cleanText, detectedEncoding };
}

/**
 * Reads a user-picked .txt / .json / .md file 100% client-side with size guard & Arabic encoding support.
 */
export async function readTextFileSafely(
  file: File
): Promise<SafeReadTextFileResult> {
  if (file.size > MAX_TEXT_IMPORT_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `حجم الملف (${sizeMb} ميجابايت) يتجاوز الحد الأقصى المسموح للمتصفح (5 ميجابايت).`
    );
  }

  const buffer = await file.arrayBuffer();
  const { text, detectedEncoding } = decodeTextBufferSafely(buffer);

  return {
    text,
    fileName: file.name,
    baseTitle: deriveCleanBaseTitle(file.name),
    sizeBytes: file.size,
    wordCount: countWordsFast(text),
    detectedEncoding,
  };
}
