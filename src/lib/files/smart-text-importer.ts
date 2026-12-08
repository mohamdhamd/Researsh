import {
  cleanRawAiText,
  type ImportBlock,
  type ImportReferenceInput,
  type ResearchImport,
} from '@/lib/import-schema';
import {
  type ConvertedReportPayload,
  convertImportToReportPayload,
} from '@/lib/import-to-tiptap';
import {
  diagnoseAndParseJson,
  type JsonDoctorReport,
} from '@/lib/json-doctor';
import { countWordsFast, deriveCleanBaseTitle } from '@/lib/files/read-text-file';
import type { ReportReferenceItem } from '@/types';

export const LARGE_TEXT_CHUNK_THRESHOLD_CHARS = 12000;

export type InspectedImportFile =
  | {
      kind: 'backup';
      wordCount: number;
      charCount: number;
    }
  | {
      kind: 'json_report';
      wordCount: number;
      charCount: number;
      doctor: JsonDoctorReport;
    }
  | {
      kind: 'plain_text';
      wordCount: number;
      charCount: number;
      lineCount: number;
      isLarge: boolean;
    };

export interface TextChunkItem {
  index: number;
  total: number;
  label: string;
  text: string;
  wordCount: number;
  charCount: number;
}

/**
 * Automatically inspects .txt / .json / .md content and routes cleanly:
 * - Full Backup JSON (`app === "research-vault"` + `schemaVersion === 1`)
 * - Valid or fixable Research JSON (even when saved inside a `.txt` file!)
 * - Plain Text or Markdown document
 */
export function inspectImportedFile(
  rawText: string,
  fileName: string
): InspectedImportFile {
  const trimmed = rawText.trim();
  const wordCount = countWordsFast(rawText);
  const charCount = rawText.length;

  // 1. Check if text looks like JSON or wraps ```json with research/backup fields
  const lowerExt = fileName.toLowerCase();
  const isJsonExt = lowerExt.endsWith('.json');
  const startsLikeJson = trimmed.startsWith('{') || trimmed.startsWith('[');
  const hasFencedJsonHint =
    /```json[\s\S]*?"(blocks|title|schemaVersion|app)"\s*:/.test(trimmed);
  const looksLikeReportJson =
    isJsonExt ||
    startsLikeJson ||
    hasFencedJsonHint ||
    (/"title"\s*:/.test(trimmed.slice(0, 1500)) &&
      /"blocks"\s*:/.test(trimmed));

  if (looksLikeReportJson) {
    const { candidate } = cleanRawAiText(trimmed);
    try {
      const obj = JSON.parse(candidate) as Record<string, unknown> | null;
      if (
        obj &&
        typeof obj === 'object' &&
        !Array.isArray(obj) &&
        obj.schemaVersion === 1 &&
        (obj.app === 'research-vault' ||
          Array.isArray(obj.reports) ||
          Array.isArray(obj.folders))
      ) {
        return {
          kind: 'backup',
          wordCount,
          charCount,
        };
      }
    } catch {
      // Let diagnoseAndParseJson report syntax diagnostics when clearly intended as JSON
    }

    const doctor = diagnoseAndParseJson(trimmed);
    if (
      isJsonExt ||
      startsLikeJson ||
      hasFencedJsonHint ||
      doctor.status === 'valid' ||
      doctor.status === 'fixable'
    ) {
      return {
        kind: 'json_report',
        wordCount,
        charCount,
        doctor,
      };
    }
  }

  let lineCount = 1;
  for (let i = 0; i < rawText.length; i += 1) {
    if (rawText.charCodeAt(i) === 10) lineCount += 1;
  }

  return {
    kind: 'plain_text',
    wordCount,
    charCount,
    lineCount,
    isLarge: charCount > LARGE_TEXT_CHUNK_THRESHOLD_CHARS,
  };
}

function isTableSeparatorLine(line: string): boolean {
  const t = line.trim();
  if (!t.includes('|') || !t.includes('-')) return false;
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{0,}:?\s*\|?$/.test(t);
}

function parseTableRowCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((c) => c.trim());
}

/**
 * Extracts unique http(s) URLs cleanly without exponential regex backtracking on huge files.
 */
function extractUniqueUrlsLinear(text: string, limit = 80): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')\]\u060C\u061B]+/gi);
  if (!matches) return [];
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const raw of matches) {
    let url = raw.trim();
    while (/[.,،؛:!؟)\]]$/.test(url)) {
      url = url.slice(0, -1);
    }
    if (url.length < 10 || seen.has(url)) continue;
    seen.add(url);
    unique.push(url);
    if (unique.length >= limit) break;
  }
  return unique;
}

/**
 * Builds clean summary from the first 2-3 prose sentences.
 */
function deriveAutoSummaryFromBlocks(blocks: ImportBlock[]): string {
  for (const b of blocks) {
    if (b.type === 'paragraph') {
      const clean = b.text.replace(/\*\*|\*|`/g, '').trim();
      if (clean.length >= 20) {
        return clean.length > 260 ? `${clean.slice(0, 257)}...` : clean;
      }
    }
  }
  return '';
}

/**
 * Deterministic, linear-time Markdown / Plain-Text -> TipTap report payload converter.
 * Safe for 100,000+ word reports offline on mobile with zero AI calls required.
 */
export function convertPlainTextToReportPayload(
  rawText: string,
  options?: {
    fallbackTitle?: string;
    fileName?: string;
    extractUrlsToReferences?: boolean;
    existingReferences?: ReportReferenceItem[];
  }
): ConvertedReportPayload {
  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  const blocks: ImportBlock[] = [];
  let extractedH1Title = '';

  let idx = 0;
  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (!trimmed) {
      idx += 1;
      continue;
    }

    // 1. Fenced code block ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      idx += 1;
      while (idx < lines.length && !lines[idx].trim().startsWith('```')) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      if (idx < lines.length) idx += 1; // skip closing fence
      const codeText = codeLines.join('\n').trimEnd();
      if (codeText) {
        blocks.push({
          type: 'code',
          language: lang,
          code: codeText,
        });
      }
      continue;
    }

    // 2. Horizontal Divider --- or *** or ===
    if (/^(-{3,}|\*{3,}|={3,})$/.test(trimmed)) {
      blocks.push({ type: 'divider' });
      idx += 1;
      continue;
    }

    // 3. Headings # , ## , ###
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const text = headingMatch[2].trim();
      if (level === 1 && !extractedH1Title) {
        extractedH1Title = text;
      }
      blocks.push({ type: 'heading', level, text });
      idx += 1;
      continue;
    }

    // 4. Markdown Table (header row + separator row)
    if (
      trimmed.includes('|') &&
      idx + 1 < lines.length &&
      isTableSeparatorLine(lines[idx + 1])
    ) {
      const headers = parseTableRowCells(trimmed);
      idx += 2; // skip header & separator
      const rows: string[][] = [];
      while (
        idx < lines.length &&
        lines[idx].trim().includes('|') &&
        !isTableSeparatorLine(lines[idx])
      ) {
        rows.push(parseTableRowCells(lines[idx]));
        idx += 1;
      }
      if (headers.length > 0) {
        blocks.push({ type: 'table', headers, rows });
      }
      continue;
    }

    // 5. Blockquote lines > ...
    if (/^>\s*/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (idx < lines.length && /^>\s*/.test(lines[idx].trim())) {
        const cleanQ = lines[idx].trim().replace(/^>\s*/, '').trim();
        if (cleanQ) quoteLines.push(cleanQ);
        idx += 1;
      }
      if (quoteLines.length > 0) {
        blocks.push({
          type: 'quote',
          text: quoteLines.join('\n'),
          attribution: '',
        });
      }
      continue;
    }

    // 6. Bullet list (- , * , • )
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
        const itemText = lines[idx].trim().replace(/^[-*•]\s+/, '').trim();
        if (itemText) items.push(itemText);
        idx += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'bulletList', items });
      }
      continue;
    }

    // 7. Ordered list (1. , 1) , 1- )
    if (/^\d+[.)\-]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^\d+[.)\-]\s+/.test(lines[idx].trim())) {
        const itemText = lines[idx].trim().replace(/^\d+[.)\-]\s+/, '').trim();
        if (itemText) items.push(itemText);
        idx += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'orderedList', items });
      }
      continue;
    }

    // 8. Standard prose paragraph until blank line or structural prefix
    const paraLines: string[] = [trimmed];
    idx += 1;
    while (idx < lines.length) {
      const nextTrimmed = lines[idx].trim();
      if (
        !nextTrimmed ||
        nextTrimmed.startsWith('```') ||
        /^(#{1,3})\s+/.test(nextTrimmed) ||
        /^(-{3,}|\*{3,}|={3,})$/.test(nextTrimmed) ||
        /^>\s*/.test(nextTrimmed) ||
        /^[-*•]\s+/.test(nextTrimmed) ||
        /^\d+[.)\-]\s+/.test(nextTrimmed) ||
        (nextTrimmed.includes('|') &&
          idx + 1 < lines.length &&
          isTableSeparatorLine(lines[idx + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrimmed);
      idx += 1;
    }

    blocks.push({
      type: 'paragraph',
      text: paraLines.join(' '),
      highlight: undefined,
      textColor: undefined,
      refKeys: [],
    });
  }

  if (blocks.length === 0) {
    blocks.push({
      type: 'paragraph',
      text: trimmedFallback(normalized),
      highlight: undefined,
      textColor: undefined,
      refKeys: [],
    });
  }

  const references: ImportReferenceInput[] =
    options?.extractUrlsToReferences === false
      ? []
      : extractUniqueUrlsLinear(normalized).map((url, rIdx) => {
          let hostTitle = url;
          try {
            hostTitle = new URL(url).hostname.replace(/^www\./, '');
          } catch {
            // Keep full url
          }
          return {
            key: `ref-${rIdx + 1}`,
            title: hostTitle,
            url,
            type: 'article' as const,
            summary: '',
          };
        });

  const cleanFileFallback = options?.fileName
    ? deriveCleanBaseTitle(options.fileName)
    : '';
  const finalTitle =
    options?.fallbackTitle?.trim() ||
    extractedH1Title ||
    cleanFileFallback ||
    'تقرير نصي مستورد';

  const syntheticImport: ResearchImport = {
    title: finalTitle.slice(0, 290),
    summary: deriveAutoSummaryFromBlocks(blocks),
    tags: [],
    status: 'new',
    references,
    attachments: [],
    blocks,
    notes: [],
    recallCards: [],
    personalDecision: '',
  };

  return convertImportToReportPayload(syntheticImport, {
    existingReferences: options?.existingReferences,
  });
}

function trimmedFallback(text: string): string {
  const t = text.trim();
  return t || ' ';
}

/**
 * Splits large reports along natural heading / paragraph boundaries for smooth AI chunk handoff.
 */
export function chunkLargeTextForAi(
  rawText: string,
  maxChunkChars = 11000
): TextChunkItem[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.length <= maxChunkChars) {
    return [
      {
        index: 0,
        total: 1,
        label: 'الجزء 1 من 1',
        text: trimmed,
        wordCount: countWordsFast(trimmed),
        charCount: trimmed.length,
      },
    ];
  }

  const rawChunks: string[] = [];
  let cursor = 0;
  const len = trimmed.length;
  const minSplitOffset = Math.floor(maxChunkChars * 0.5);

  while (cursor < len) {
    if (len - cursor <= maxChunkChars) {
      rawChunks.push(trimmed.slice(cursor).trim());
      break;
    }

    const windowEnd = cursor + maxChunkChars;
    let splitPos = -1;

    // Prefer splitting cleanly before a Markdown heading (# / ##)
    const headingIdx = trimmed.lastIndexOf('\n#', windowEnd);
    if (headingIdx >= cursor + minSplitOffset) {
      splitPos = headingIdx + 1;
    }

    // Next preference: double newline paragraph break
    if (splitPos === -1) {
      const paraIdx = trimmed.lastIndexOf('\n\n', windowEnd);
      if (paraIdx >= cursor + minSplitOffset) {
        splitPos = paraIdx + 2;
      }
    }

    // Next preference: single line break
    if (splitPos === -1) {
      const lineIdx = trimmed.lastIndexOf('\n', windowEnd);
      if (lineIdx >= cursor + minSplitOffset) {
        splitPos = lineIdx + 1;
      }
    }

    // Next preference: whitespace boundary
    if (splitPos === -1) {
      const spaceIdx = trimmed.lastIndexOf(' ', windowEnd);
      if (spaceIdx >= cursor + minSplitOffset) {
        splitPos = spaceIdx + 1;
      }
    }

    if (splitPos === -1 || splitPos <= cursor) {
      splitPos = windowEnd;
    }

    const piece = trimmed.slice(cursor, splitPos).trim();
    if (piece) rawChunks.push(piece);
    cursor = splitPos;
  }

  const total = rawChunks.length;
  return rawChunks.map((chunkText, index) => ({
    index,
    total,
    label: `الجزء ${index + 1} من ${total}`,
    text: chunkText,
    wordCount: countWordsFast(chunkText),
    charCount: chunkText.length,
  }));
}
