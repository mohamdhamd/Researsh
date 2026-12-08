import type {
  ImportBlock,
  ImportCalloutVariant,
  ImportHighlightName,
  ImportNoteColorName,
  ImportTextColorName,
  ResearchImport,
} from '@/lib/import-schema';
import type { CalloutTone } from '@/lib/report-constants';
import type { TipTapMark, TipTapNode } from '@/lib/tiptap-utils';
import type {
  RecallCardItem,
  ReportAttachmentItem,
  ReportNoteItem,
  ReportReferenceItem,
  ReportStatus,
  StructuredSummary,
} from '@/types';

const HIGHLIGHT_HEX_MAP: Record<ImportHighlightName, string> = {
  yellow: '#FEF08A',
  green: '#BBF7D0',
  blue: '#BFDBFE',
  rose: '#FECDD3',
};

const TEXT_COLOR_HEX_MAP: Record<ImportTextColorName, string | null> = {
  default: null,
  accent: '#0F766E',
  muted: '#6B7280',
  danger: '#B91C1C',
  success: '#15803D',
};

const NOTE_COLOR_HEX_MAP: Record<ImportNoteColorName, string> = {
  yellow: '#FEF3C7',
  green: '#CCFBF1',
  blue: '#DBEAFE',
  rose: '#FCE7F3',
};

const CALLOUT_VARIANT_MAP: Record<ImportCalloutVariant, CalloutTone> = {
  info: 'info',
  warning: 'warning',
  takeaway: 'key',
  example: 'example',
};

function generateClientUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `imp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Converts inline `**bold**`, `*italic*`, and `` `code` `` Markdown markers into TipTap text nodes
 * while preserving base marks (such as semantic highlight colors and curated text colors).
 */
export function parseInlineMarkdownToTipTap(
  rawText: string,
  baseMarks: TipTapMark[] = []
): TipTapNode[] {
  const nodes: TipTapNode[] = [];
  const inlinePattern = /(\*\*[^*]+?\*\*|\*[^*\n]+?\*|`[^`\n]+?`)/g;
  let lastIndex = 0;

  for (const match of rawText.matchAll(inlinePattern)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      const plainSegment = rawText.slice(lastIndex, matchIndex);
      if (plainSegment) {
        nodes.push({
          type: 'text',
          text: plainSegment,
          ...(baseMarks.length > 0 ? { marks: [...baseMarks] } : {}),
        });
      }
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      const inner = token.slice(2, -2);
      if (inner) {
        nodes.push({
          type: 'text',
          text: inner,
          marks: [...baseMarks, { type: 'bold' }],
        });
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      const inner = token.slice(1, -1);
      if (inner) {
        nodes.push({
          type: 'text',
          text: inner,
          marks: [...baseMarks, { type: 'italic' }],
        });
      }
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const inner = token.slice(1, -1);
      if (inner) {
        nodes.push({
          type: 'text',
          text: inner,
          marks: [...baseMarks, { type: 'code' }],
        });
      }
    }

    lastIndex = matchIndex + token.length;
  }

  if (lastIndex < rawText.length) {
    const tail = rawText.slice(lastIndex);
    if (tail) {
      nodes.push({
        type: 'text',
        text: tail,
        ...(baseMarks.length > 0 ? { marks: [...baseMarks] } : {}),
      });
    }
  }

  if (nodes.length === 0 && rawText) {
    nodes.push({
      type: 'text',
      text: rawText,
      ...(baseMarks.length > 0 ? { marks: [...baseMarks] } : {}),
    });
  }

  return nodes;
}

interface RefMappingEntry {
  ref: ReportReferenceItem;
  citationNumber: number;
}

function buildReferenceLookup(
  importedRefs: ResearchImport['references'],
  existingReferences: ReportReferenceItem[]
): {
  keyMap: Map<string, RefMappingEntry>;
  addedRefs: ReportReferenceItem[];
  mergedRefs: ReportReferenceItem[];
} {
  const keyMap = new Map<string, RefMappingEntry>();
  const mergedRefs: ReportReferenceItem[] = [...existingReferences];
  const addedRefs: ReportReferenceItem[] = [];
  const now = new Date().toISOString();

  for (const item of importedRefs) {
    const normalizedTitle = item.title.trim().toLowerCase();
    const normalizedUrl = item.url.trim().toLowerCase();

    const existingIndex = mergedRefs.findIndex(
      (r) =>
        (normalizedUrl && r.url.trim().toLowerCase() === normalizedUrl) ||
        r.title.trim().toLowerCase() === normalizedTitle
    );

    if (existingIndex !== -1) {
      keyMap.set(item.key, {
        ref: mergedRefs[existingIndex],
        citationNumber: existingIndex + 1,
      });
      continue;
    }

    const created: ReportReferenceItem = {
      id: generateClientUuid(),
      title: item.title,
      url: item.url,
      type: item.type ?? 'article',
      summary: item.summary,
      createdAt: now,
    };

    mergedRefs.push(created);
    addedRefs.push(created);
    keyMap.set(item.key, {
      ref: created,
      citationNumber: mergedRefs.length,
    });
  }

  return { keyMap, addedRefs, mergedRefs };
}

function convertBlockToTipTapNode(
  block: ImportBlock,
  refMap: Map<string, RefMappingEntry>,
  collectedAttachments: ReportAttachmentItem[]
): TipTapNode {
  switch (block.type) {
    case 'heading':
      return {
        type: 'heading',
        attrs: { level: block.level, dir: 'auto' },
        content: [{ type: 'text', text: block.text }],
      };

    case 'paragraph': {
      const baseMarks: TipTapMark[] = [];
      if (block.highlight) {
        baseMarks.push({
          type: 'highlight',
          attrs: { color: HIGHLIGHT_HEX_MAP[block.highlight] },
        });
      }
      const textColorHex = block.textColor
        ? TEXT_COLOR_HEX_MAP[block.textColor]
        : null;
      if (textColorHex) {
        baseMarks.push({
          type: 'textStyle',
          attrs: { color: textColorHex },
        });
      }

      const inlineNodes = parseInlineMarkdownToTipTap(block.text, baseMarks);

      if (Array.isArray(block.refKeys) && block.refKeys.length > 0) {
        const seenKeys = new Set<string>();
        for (const key of block.refKeys) {
          if (seenKeys.has(key)) continue;
          const mapped = refMap.get(key);
          if (!mapped) continue;
          seenKeys.add(key);

          inlineNodes.push({ type: 'text', text: ' ' });
          inlineNodes.push({
            type: 'text',
            text: `[${mapped.citationNumber}]`,
            marks: [
              {
                type: 'link',
                attrs: {
                  href: mapped.ref.url || `#ref-${mapped.ref.id}`,
                  refId: mapped.ref.id,
                },
              },
            ],
          });
        }
      }

      return {
        type: 'paragraph',
        attrs: { dir: 'auto' },
        content: inlineNodes,
      };
    }

    case 'callout': {
      const children: TipTapNode[] = [];
      if (block.title) {
        children.push({
          type: 'paragraph',
          attrs: { dir: 'auto' },
          content: [
            { type: 'text', text: block.title, marks: [{ type: 'bold' }] },
          ],
        });
      }
      children.push({
        type: 'paragraph',
        attrs: { dir: 'auto' },
        content: parseInlineMarkdownToTipTap(block.text),
      });

      return {
        type: 'callout',
        attrs: { tone: CALLOUT_VARIANT_MAP[block.variant ?? 'info'] },
        content: children,
      };
    }

    case 'quote': {
      const children: TipTapNode[] = [
        {
          type: 'paragraph',
          attrs: { dir: 'auto' },
          content: parseInlineMarkdownToTipTap(block.text),
        },
      ];

      if (block.attribution) {
        children.push({
          type: 'paragraph',
          attrs: { dir: 'auto' },
          content: [
            {
              type: 'text',
              text: `— ${block.attribution}`,
              marks: [{ type: 'italic' }],
            },
          ],
        });
      }

      return {
        type: 'blockquote',
        attrs: { dir: 'auto' },
        content: children,
      };
    }

    case 'table': {
      const columnCount = Math.max(1, block.headers.length);
      const headerRow: TipTapNode = {
        type: 'tableRow',
        content: block.headers.map((header) => ({
          type: 'tableHeader',
          content: [
            {
              type: 'paragraph',
              attrs: { dir: 'auto' },
              content: parseInlineMarkdownToTipTap(header || ' '),
            },
          ],
        })),
      };

      const bodyRows: TipTapNode[] = (block.rows ?? []).map((row) => ({
        type: 'tableRow',
        content: Array.from({ length: columnCount }).map((_, colIdx) => {
          const cellText = (row[colIdx] ?? '').trim();
          return {
            type: 'tableCell',
            content: [
              {
                type: 'paragraph',
                attrs: { dir: 'auto' },
                ...(cellText
                  ? { content: parseInlineMarkdownToTipTap(cellText) }
                  : {}),
              },
            ],
          };
        }),
      }));

      return {
        type: 'table',
        content: [headerRow, ...bodyRows],
      };
    }

    case 'code':
      return {
        type: 'codeBlock',
        attrs: block.language ? { language: block.language } : {},
        content: [{ type: 'text', text: block.code }],
      };

    case 'divider':
      return {
        type: 'horizontalRule',
      };

    case 'image': {
      const attachmentId = generateClientUuid();
      const title = block.alt || block.caption || 'صورة مدرجة';
      collectedAttachments.push({
        id: attachmentId,
        kind: 'image_link',
        title,
        caption: block.caption,
        externalUrl: block.url,
        createdAt: new Date().toISOString(),
      });
      return {
        type: 'image',
        attrs: {
          src: block.url,
          alt: block.alt || block.caption,
          title: block.caption || title,
          attachmentId,
        },
      };
    }

    case 'bulletList':
    case 'orderedList':
      return {
        type: block.type,
        content: block.items.map((item) => ({
          type: 'listItem',
          attrs: { dir: 'auto' },
          content: [
            {
              type: 'paragraph',
              attrs: { dir: 'auto' },
              content: parseInlineMarkdownToTipTap(item),
            },
          ],
        })),
      };
  }
}

export function extractPlainTextFromTipTapDoc(doc: TipTapNode): string {
  const lines: string[] = [];

  function walk(node: TipTapNode): string {
    if (typeof node.text === 'string') {
      return node.text;
    }
    if (!Array.isArray(node.content)) {
      return '';
    }
    return node.content.map(walk).join('');
  }

  for (const child of doc.content ?? []) {
    if (child.type === 'bulletList' || child.type === 'orderedList') {
      for (const li of child.content ?? []) {
        const line = walk(li).trim();
        if (line) lines.push(line);
      }
      continue;
    }

    if (child.type === 'callout' || child.type === 'blockquote') {
      for (const inner of child.content ?? []) {
        const line = walk(inner).trim();
        if (line) lines.push(line);
      }
      continue;
    }

    if (child.type === 'table') {
      for (const row of child.content ?? []) {
        const cells = (row.content ?? [])
          .map((cell) => walk(cell).trim())
          .filter(Boolean);
        if (cells.length > 0) {
          lines.push(cells.join(' | '));
        }
      }
      continue;
    }

    const line = walk(child).trim();
    if (line) lines.push(line);
  }

  return lines.join('\n\n');
}

export interface ConvertedReportPayload {
  title: string;
  summary: string;
  tags: string[];
  status: ReportStatus;
  contentJson: TipTapNode;
  plainText: string;
  references: ReportReferenceItem[];
  notes: ReportNoteItem[];
  attachments: ReportAttachmentItem[];
  recallCards: RecallCardItem[];
  personalDecision?: string;
  structuredSummary?: StructuredSummary | null;
  /** Newly added references only (useful when appending onto an existing report). */
  addedReferences: ReportReferenceItem[];
  /** All converted blocks ready to append cleanly. */
  appendedBlocks: TipTapNode[];
  /** Unified reference list combining existing + newly added references. */
  mergedReferences: ReportReferenceItem[];
}

/**
 * Deterministically converts a validated ResearchImport JSON object into styled TipTap JSON & Report payload.
 */
export function convertImportToReportPayload(
  parsed: ResearchImport,
  options?: { existingReferences?: ReportReferenceItem[] }
): ConvertedReportPayload {
  const existingRefs = options?.existingReferences ?? [];
  const { keyMap, addedRefs, mergedRefs } = buildReferenceLookup(
    parsed.references,
    existingRefs
  );

  const now = new Date().toISOString();
  const blockAttachments: ReportAttachmentItem[] = [];
  const tiptapBlocks = parsed.blocks.map((block) =>
    convertBlockToTipTapNode(block, keyMap, blockAttachments)
  );

  const importedExtraAttachments: ReportAttachmentItem[] = (
    parsed.attachments ?? []
  ).map((att) => ({
    id: generateClientUuid(),
    kind: att.kind,
    title: att.title,
    caption: att.caption,
    externalUrl: att.externalUrl,
    createdAt: now,
  }));

  const attachments = [...importedExtraAttachments, ...blockAttachments];

  const contentJson: TipTapNode = {
    type: 'doc',
    content: tiptapBlocks,
  };

  const plainText = extractPlainTextFromTipTapDoc(contentJson);

  const notes: ReportNoteItem[] = parsed.notes.map((n) => ({
    id: generateClientUuid(),
    quote: n.quote,
    noteText: n.noteText,
    color: NOTE_COLOR_HEX_MAP[n.color ?? 'yellow'],
    createdAt: now,
    updatedAt: now,
  }));

  const recallCards: RecallCardItem[] = (parsed.recallCards ?? []).map(
    (card) => ({
      id: generateClientUuid(),
      question: card.question,
      answer: card.answer,
      lastReviewedAt: null,
    })
  );

  const structuredSummary: StructuredSummary | null = parsed.structuredSummary
    ? {
        tldr: parsed.structuredSummary.tldr,
        keyPoints: parsed.structuredSummary.keyPoints ?? [],
        keyTerms: parsed.structuredSummary.keyTerms ?? [],
        actionableTakeaway: parsed.structuredSummary.actionableTakeaway ?? '',
        style: parsed.structuredSummary.style,
        updatedAt: parsed.structuredSummary.updatedAt ?? now,
      }
    : null;

  return {
    title: parsed.title,
    summary: parsed.summary || structuredSummary?.tldr || '',
    tags: Array.from(new Set(parsed.tags.map((t) => t.trim()).filter(Boolean))),
    status: parsed.status,
    contentJson,
    plainText,
    references: addedRefs,
    notes,
    attachments,
    recallCards,
    personalDecision: parsed.personalDecision ?? '',
    structuredSummary,
    addedReferences: addedRefs,
    appendedBlocks: tiptapBlocks,
    mergedReferences: mergedRefs,
  };
}
