import { isValidTipTapDoc, type TipTapNode } from '@/lib/tiptap-utils';

export type SpeakableBlockKind =
  | 'title'
  | 'heading'
  | 'paragraph'
  | 'callout'
  | 'quote'
  | 'list'
  | 'table';

export interface SpeakableBlock {
  blockIndex: number;
  /** Matches the top-level index inside TipTap `doc.content` for paragraph highlight/jump */
  docChildIndex: number | null;
  nodeId: string;
  kind: SpeakableBlockKind;
  speakText: string;
  displayLabel: string;
  sectionHeading: string;
  contentHash: string;
}

export interface SpeechExtractOptions {
  includeCodeCue?: boolean;
  includeSummary?: boolean;
}

const CALLOUT_PREFIXES: Record<string, string> = {
  key: 'الخلاصة: ',
  warning: 'تنبيه مهم: ',
  example: 'مثال عملي: ',
  info: 'ملاحظة: ',
};

export function hashSpeakableText(text: string): string {
  // Fast deterministic 32-bit FNV-1a hex hash for incremental audio cache matching
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Strips raw URLs, footnote brackets `[1]`, Markdown formatting symbols, and noisy punctuation
 * while keeping readable Arabic and English technical terms intact.
 */
export function normalizeTextForSpeech(raw: string): string {
  let text = raw
    // Strip markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
    // Strip bare URLs so TTS never reads "https colon slash slash..."
    .replace(/https?:\/\/[^\s)»"']+/gi, ' ')
    // Strip inline citation markers like [1] or [1، 2]
    .replace(/\[\s*\d+(?:\s*[,،-]\s*\d+)*\s*\]/g, ' ')
    // Remove Markdown wrappers (**bold**, *italic*, __underline__, `code`, headings)
    .replace(/\*\*([^*]+?)\*\*/g, '$1')
    .replace(/__([^_]+?)__/g, '$1')
    .replace(/`([^`]+?)`/g, '$1')
    .replace(/(^|\s)[*_~]{1,3}(?=\S)|(?<=\S)[*_~]{1,3}(?=\s|$)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    // Clean extra whitespace and punctuation noise
    .replace(/[•▪◦]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove orphaned spaces before punctuation
  text = text.replace(/\s+([،.؛؟!:!])/g, '$1');
  return text;
}

function extractInlineTextFromNode(node: TipTapNode): string {
  if (typeof node.text === 'string') {
    const hasLinkMark = node.marks?.some((m) => m.type === 'link');
    const txt = node.text;
    if (hasLinkMark) {
      // Skip pure footnote citations [1]
      if (/^\[\d+\]$/.test(txt.trim())) return '';
      // Replace raw URL anchor labels cleanly
      if (/^https?:\/\//i.test(txt.trim())) return 'رابط خارجي';
    }
    return txt;
  }

  if (!Array.isArray(node.content)) {
    return '';
  }

  return node.content.map(extractInlineTextFromNode).join('');
}

function collectListItemsText(listNode: TipTapNode, ordered: boolean): string {
  const items = listNode.content ?? [];
  const spokenParts: string[] = [];

  items.forEach((li, idx) => {
    const itemText = normalizeTextForSpeech(extractInlineTextFromNode(li));
    if (!itemText) return;
    if (ordered) {
      spokenParts.push(`أولًا، `.startsWith('أ') && idx === 0 ? `أولًا: ${itemText}` : `النقطة ${idx + 1}: ${itemText}`);
    } else {
      spokenParts.push(itemText);
    }
  });

  if (spokenParts.length === 0) return '';
  return spokenParts.join('. ');
}

function collectTableSpeechText(tableNode: TipTapNode): string {
  const rows = tableNode.content ?? [];
  if (rows.length === 0) return '';

  const firstRowCells = rows[0]?.content ?? [];
  const hasHeaders = firstRowCells.some((c) => c.type === 'tableHeader');
  const headers = firstRowCells.map((c) =>
    normalizeTextForSpeech(extractInlineTextFromNode(c))
  );

  const dataRows = hasHeaders ? rows.slice(1) : rows;
  if (dataRows.length === 0 && headers.some(Boolean)) {
    return `جدول يحتوي على الأعمدة: ${headers.filter(Boolean).join('، ')}.`;
  }

  const spokenRows: string[] = [];
  dataRows.slice(0, 25).forEach((row, rIdx) => {
    const cells = (row.content ?? []).map((c) =>
      normalizeTextForSpeech(extractInlineTextFromNode(c))
    );
    const cellPairs = cells
      .map((val, cIdx) => {
        if (!val) return '';
        const h = hasHeaders ? headers[cIdx] : '';
        return h ? `${h}: ${val}` : val;
      })
      .filter(Boolean);

    if (cellPairs.length > 0) {
      spokenRows.push(`صف ${rIdx + 1}: ${cellPairs.join('، ')}`);
    }
  });

  if (spokenRows.length === 0) return '';
  return `بيانات الجدول. ${spokenRows.join('. ')}.`;
}

function buildDisplayLabel(speakText: string, max = 56): string {
  const trimmed = speakText.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max).trim()}...`;
}

/**
 * Extracts deterministic, speech-ready blocks from a Research Report's title, summary, and TipTap JSON.
 */
export function extractSpeakableBlocks(
  report: {
    title: string;
    summary?: string;
    contentJson: unknown;
    plainText?: string;
  },
  options: SpeechExtractOptions = {}
): SpeakableBlock[] {
  const { includeCodeCue = true, includeSummary = true } = options;
  const blocks: SpeakableBlock[] = [];
  const hashCounts = new Map<string, number>();

  function pushBlock(
    params: Omit<SpeakableBlock, 'blockIndex' | 'nodeId' | 'contentHash'> & {
      fixedId?: string;
    }
  ) {
    const clean = params.speakText.trim();
    if (!clean) return;

    const contentHash = hashSpeakableText(`${params.kind}:${clean}`);
    let nodeId = params.fixedId;
    if (!nodeId) {
      const seen = hashCounts.get(contentHash) ?? 0;
      hashCounts.set(contentHash, seen + 1);
      nodeId = seen === 0 ? `seg-${contentHash}` : `seg-${contentHash}-${seen}`;
    }

    blocks.push({
      blockIndex: blocks.length,
      docChildIndex: params.docChildIndex,
      nodeId,
      kind: params.kind,
      speakText: clean,
      displayLabel: params.displayLabel,
      sectionHeading: params.sectionHeading,
      contentHash,
    });
  }

  const cleanTitle = normalizeTextForSpeech(report.title || '');
  const cleanSummary = includeSummary
    ? normalizeTextForSpeech(report.summary || '')
    : '';

  if (cleanTitle) {
    const introSpeak = cleanSummary
      ? `${cleanTitle}. ملخص التقرير: ${cleanSummary}`
      : cleanTitle;
    pushBlock({
      fixedId: 'meta-title',
      docChildIndex: null,
      kind: 'title',
      speakText: introSpeak,
      displayLabel: cleanTitle,
      sectionHeading: cleanTitle,
    });
  }

  let currentSectionHeading = cleanTitle || 'متن التقرير';

  if (isValidTipTapDoc(report.contentJson) && Array.isArray(report.contentJson.content)) {
    report.contentJson.content.forEach((node, childIdx) => {
      if (node.type === 'heading') {
        const headingText = normalizeTextForSpeech(extractInlineTextFromNode(node));
        if (headingText) {
          currentSectionHeading = headingText;
          pushBlock({
            docChildIndex: childIdx,
            kind: 'heading',
            speakText: headingText,
            displayLabel: headingText,
            sectionHeading: currentSectionHeading,
          });
        }
        return;
      }

      if (node.type === 'paragraph') {
        const paraText = normalizeTextForSpeech(extractInlineTextFromNode(node));
        if (paraText) {
          pushBlock({
            docChildIndex: childIdx,
            kind: 'paragraph',
            speakText: paraText,
            displayLabel: buildDisplayLabel(paraText),
            sectionHeading: currentSectionHeading,
          });
        }
        return;
      }

      if (node.type === 'callout') {
        const tone = String(node.attrs?.tone ?? 'info');
        const prefix = CALLOUT_PREFIXES[tone] ?? CALLOUT_PREFIXES.info;
        const inner = normalizeTextForSpeech(
          (node.content ?? []).map(extractInlineTextFromNode).join(' — ')
        );
        if (inner) {
          const speakText = `${prefix}${inner}`;
          pushBlock({
            docChildIndex: childIdx,
            kind: 'callout',
            speakText,
            displayLabel: buildDisplayLabel(speakText),
            sectionHeading: currentSectionHeading,
          });
        }
        return;
      }

      if (node.type === 'blockquote') {
        const inner = normalizeTextForSpeech(
          (node.content ?? []).map(extractInlineTextFromNode).join(' ')
        );
        if (inner) {
          const speakText = `اقتباس: ${inner}`;
          pushBlock({
            docChildIndex: childIdx,
            kind: 'quote',
            speakText,
            displayLabel: buildDisplayLabel(speakText),
            sectionHeading: currentSectionHeading,
          });
        }
        return;
      }

      if (node.type === 'bulletList' || node.type === 'orderedList') {
        const listText = collectListItemsText(node, node.type === 'orderedList');
        if (listText) {
          pushBlock({
            docChildIndex: childIdx,
            kind: 'list',
            speakText: listText,
            displayLabel: buildDisplayLabel(listText),
            sectionHeading: currentSectionHeading,
          });
        }
        return;
      }

      if (node.type === 'table') {
        const tableText = collectTableSpeechText(node);
        if (tableText) {
          pushBlock({
            docChildIndex: childIdx,
            kind: 'table',
            speakText: tableText,
            displayLabel: 'جدول بيانات ومقارنة',
            sectionHeading: currentSectionHeading,
          });
        }
        return;
      }

      if (node.type === 'codeBlock') {
        if (includeCodeCue) {
          pushBlock({
            docChildIndex: childIdx,
            kind: 'paragraph',
            speakText: 'يوجد هنا مثال كود برمجي، يمكنك قراءته على الشاشة.',
            displayLabel: 'مثال كود برمجي',
            sectionHeading: currentSectionHeading,
          });
        }
        return;
      }

      // Skip horizontalRule and standalone images
    });

    return blocks;
  }

  // Fallback for legacy reports that only have plainText
  const fallbackParagraphs = (report.plainText ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => normalizeTextForSpeech(p))
    .filter(Boolean);

  fallbackParagraphs.forEach((p, idx) => {
    pushBlock({
      docChildIndex: idx,
      kind: 'paragraph',
      speakText: p,
      displayLabel: buildDisplayLabel(p),
      sectionHeading: currentSectionHeading,
    });
  });

  return blocks;
}

/**
 * Splits long text into natural sentence chunks (<= 180 chars) cleanly at Arabic/English punctuation
 * to prevent the Chrome/Android Web Speech API ~15s silent cutoff bug.
 */
export function splitForWebSpeech(rawText: string, maxLen = 180): string[] {
  const cleaned = normalizeTextForSpeech(rawText);
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentenceTokens = cleaned
    .split(/(?<=[.،؛؟!\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  for (const sentence of sentenceTokens) {
    if (sentence.length > maxLen) {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      // Split oversized clause along word boundaries
      const words = sentence.split(/\s+/);
      let wordBuf = '';
      for (const word of words) {
        if (!wordBuf) {
          wordBuf = word;
        } else if (wordBuf.length + 1 + word.length <= maxLen) {
          wordBuf = `${wordBuf} ${word}`;
        } else {
          chunks.push(wordBuf);
          wordBuf = word;
        }
      }
      if (wordBuf) chunks.push(wordBuf);
      continue;
    }

    if (!buffer) {
      buffer = sentence;
    } else if (buffer.length + 1 + sentence.length <= maxLen) {
      buffer = `${buffer} ${sentence}`;
    } else {
      chunks.push(buffer);
      buffer = sentence;
    }
  }

  if (buffer) {
    chunks.push(buffer);
  }

  return chunks;
}
