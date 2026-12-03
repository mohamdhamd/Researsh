import type { Editor } from '@tiptap/react';
import { isValidTipTapDoc, type TipTapNode } from '@/lib/tiptap-utils';

export interface ReportExportSection {
  id: string;
  title: string;
  level: 0 | 1 | 2;
  /** Index of the first heading inside extractTocHeadings (H1/H2/H3) if applicable */
  tocStartIndex: number | null;
  nodes: TipTapNode[];
}

function collectPlainText(node: TipTapNode): string {
  if (typeof node.text === 'string') return node.text;
  if (!Array.isArray(node.content)) return '';
  return node.content.map(collectPlainText).join('');
}

function isMeaningfullyNonEmptyNode(node: TipTapNode): boolean {
  if (
    node.type === 'image' ||
    node.type === 'horizontalRule' ||
    node.type === 'table' ||
    node.type === 'codeBlock'
  ) {
    return true;
  }
  if (node.type === 'callout' || node.type === 'blockquote') return true;
  if (node.type === 'bulletList' || node.type === 'orderedList') return true;
  return collectPlainText(node).trim().length > 0;
}

/**
 * Splits a TipTap document into selectable top-level sections based on H1 & H2 headings,
 * preserving any introductory content preceding the first H1/H2 heading.
 */
export function splitReportIntoSections(doc: unknown): ReportExportSection[] {
  if (!isValidTipTapDoc(doc) || !Array.isArray(doc.content)) {
    return [];
  }

  const sections: ReportExportSection[] = [];
  let introNodes: TipTapNode[] = [];
  let activeSection: ReportExportSection | null = null;
  let tocCursor = 0;

  for (const node of doc.content) {
    if (node.type === 'heading') {
      const rawLevel = Number(node.attrs?.level ?? 2);
      const text = collectPlainText(node).trim();

      if (rawLevel === 1 || rawLevel === 2) {
        if (!activeSection && introNodes.some(isMeaningfullyNonEmptyNode)) {
          sections.push({
            id: 'intro',
            title: 'مقدمة التقرير (قبل أول عنوان)',
            level: 0,
            tocStartIndex: null,
            nodes: introNodes,
          });
          introNodes = [];
        } else if (activeSection) {
          sections.push(activeSection);
        }

        const tocIdx = text ? tocCursor : null;
        if (text) tocCursor += 1;

        activeSection = {
          id: `sec-${sections.length}`,
          title: text || 'قسم بدون عنوان',
          level: rawLevel === 1 ? 1 : 2,
          tocStartIndex: tocIdx,
          nodes: [node],
        };
        continue;
      }

      if (text) {
        tocCursor += 1;
      }
    }

    if (activeSection) {
      activeSection.nodes.push(node);
    } else {
      introNodes.push(node);
    }
  }

  if (activeSection) {
    sections.push(activeSection);
  } else if (introNodes.some(isMeaningfullyNonEmptyNode)) {
    sections.push({
      id: 'intro',
      title: 'محتوى التقرير',
      level: 0,
      tocStartIndex: null,
      nodes: introNodes,
    });
  }

  return sections;
}

/**
 * Resolves which section IDs belong to a specific Auto-TOC heading (including nested child subsections).
 */
export function getSectionIdsForTocHeading(
  doc: unknown,
  sections: ReportExportSection[],
  targetTocIndex: number
): string[] {
  if (!isValidTipTapDoc(doc) || !Array.isArray(doc.content)) {
    return sections.map((s) => s.id);
  }

  // Locate target heading's level and section index
  const startSectionPos = sections.findIndex(
    (s) => s.tocStartIndex === targetTocIndex
  );

  if (startSectionPos !== -1) {
    const startSec = sections[startSectionPos];
    const selected: string[] = [startSec.id];
    if (startSec.level === 1) {
      for (let i = startSectionPos + 1; i < sections.length; i += 1) {
        if (sections[i].level === 1) break;
        selected.push(sections[i].id);
      }
    }
    return selected;
  }

  // Fallback for H3 headings: select the owning H1/H2 section
  let currentToc = 0;
  let lastMatchingSectionId: string | null = null;
  for (const sec of sections) {
    if (sec.tocStartIndex !== null && sec.tocStartIndex <= targetTocIndex) {
      lastMatchingSectionId = sec.id;
    }
  }
  void currentToc;
  return lastMatchingSectionId ? [lastMatchingSectionId] : [];
}

/**
 * Extracts a formatted TipTap slice from a ProseMirror selection range (falling back to plain text).
 */
export function extractSelectionExportDoc(
  editor: Editor | null,
  from: number,
  to: number,
  fallbackText: string
): TipTapNode {
  if (editor && to > from) {
    try {
      const docSize = editor.state.doc.content.size;
      const safeFrom = Math.max(0, Math.min(docSize, from));
      const safeTo = Math.max(safeFrom, Math.min(docSize, to));
      if (safeTo > safeFrom) {
        const sliced = editor.state.doc.slice(safeFrom, safeTo);
        const rawJson = sliced.content.toJSON() as TipTapNode[] | undefined;
        if (Array.isArray(rawJson) && rawJson.length > 0) {
          return { type: 'doc', content: rawJson };
        }
      }
    } catch {
      // Fall back safely to plain-text paragraphs
    }
  }

  const lines = fallbackText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return {
    type: 'doc',
    content:
      lines.length > 0
        ? lines.map((line) => ({
            type: 'paragraph',
            attrs: { dir: 'auto' },
            content: [{ type: 'text', text: line }],
          }))
        : [{ type: 'paragraph', attrs: { dir: 'auto' } }],
  };
}

/**
 * Collects all attachmentIds referenced directly inside inline TipTap image nodes.
 */
export function collectInlineAttachmentIds(doc: TipTapNode): string[] {
  const ids = new Set<string>();

  function walk(node: TipTapNode) {
    if (node.type === 'image' && typeof node.attrs?.attachmentId === 'string') {
      ids.add(node.attrs.attachmentId);
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
  }

  walk(doc);
  return Array.from(ids);
}
