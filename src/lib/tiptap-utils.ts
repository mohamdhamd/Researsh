import { SEMANTIC_HIGHLIGHTS } from '@/lib/report-constants';

export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  text?: string;
  marks?: TipTapMark[];
  content?: TipTapNode[];
}

export interface TocHeading {
  index: number;
  level: 1 | 2 | 3;
  text: string;
}

export interface HighlightSnippet {
  id: string;
  color: string;
  label: string;
  text: string;
}

export function isValidTipTapDoc(value: unknown): value is TipTapNode {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return candidate.type === 'doc' && Array.isArray(candidate.content);
}

/**
 * Converts legacy plainText or legacyMarkdown objects into clean structured TipTap JSON.
 */
export function resolveInitialTipTapDoc(
  contentJson: unknown,
  plainText: string
): TipTapNode {
  if (isValidTipTapDoc(contentJson)) {
    return contentJson;
  }

  let sourceText = plainText ?? '';
  if (
    !sourceText &&
    contentJson &&
    typeof contentJson === 'object' &&
    typeof (contentJson as Record<string, unknown>).markdown === 'string'
  ) {
    sourceText = (contentJson as Record<string, string>).markdown;
  }

  const trimmed = sourceText.trim();
  if (!trimmed) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph', attrs: { dir: 'auto' } }],
    };
  }

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n');
  const nodes: TipTapNode[] = [];
  let pendingListItems: TipTapNode[] = [];

  function flushList() {
    if (pendingListItems.length > 0) {
      nodes.push({
        type: 'bulletList',
        content: pendingListItems,
      });
      pendingListItems = [];
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line === '---' || line === '***') {
      flushList();
      nodes.push({ type: 'horizontalRule' });
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushList();
      nodes.push({
        type: 'heading',
        attrs: { level: headingMatch[1].length, dir: 'auto' },
        content: [{ type: 'text', text: headingMatch[2].trim() }],
      });
      continue;
    }

    if (line.startsWith('> ')) {
      flushList();
      nodes.push({
        type: 'blockquote',
        attrs: { dir: 'auto' },
        content: [
          {
            type: 'paragraph',
            attrs: { dir: 'auto' },
            content: [{ type: 'text', text: line.slice(2).trim() }],
          },
        ],
      });
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      pendingListItems.push({
        type: 'listItem',
        attrs: { dir: 'auto' },
        content: [
          {
            type: 'paragraph',
            attrs: { dir: 'auto' },
            content: [{ type: 'text', text: bulletMatch[1].trim() }],
          },
        ],
      });
      continue;
    }

    flushList();
    nodes.push({
      type: 'paragraph',
      attrs: { dir: 'auto' },
      content: [{ type: 'text', text: line }],
    });
  }

  flushList();

  if (nodes.length === 0) {
    nodes.push({ type: 'paragraph', attrs: { dir: 'auto' } });
  }

  return { type: 'doc', content: nodes };
}

function collectNodeText(node: TipTapNode): string {
  if (typeof node.text === 'string') {
    return node.text;
  }
  if (!Array.isArray(node.content)) {
    return '';
  }
  return node.content.map(collectNodeText).join('');
}

/**
 * Extracts all H1, H2, and H3 headings in document order for Auto-TOC.
 */
export function extractTocHeadings(doc: unknown): TocHeading[] {
  if (!isValidTipTapDoc(doc) || !Array.isArray(doc.content)) {
    return [];
  }

  const headings: TocHeading[] = [];

  function walk(node: TipTapNode) {
    if (node.type === 'heading') {
      const rawLevel = Number(node.attrs?.level ?? 1);
      const level: 1 | 2 | 3 =
        rawLevel === 1 || rawLevel === 2 || rawLevel === 3 ? rawLevel : 2;
      const text = collectNodeText(node).trim();
      if (text) {
        headings.push({
          index: headings.length,
          level,
          text,
        });
      }
      return;
    }

    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
  }

  walk(doc);
  return headings;
}

function resolveHighlightMeta(rawColor: unknown): { color: string; label: string } {
  const hex =
    typeof rawColor === 'string' && rawColor.trim()
      ? rawColor.trim().toUpperCase()
      : '#FEF08A';
  const matched = SEMANTIC_HIGHLIGHTS.find(
    (item) => item.color.toUpperCase() === hex
  );
  if (matched) {
    return { color: matched.color, label: matched.label };
  }
  return { color: hex, label: 'تمييز مخصص' };
}

/**
 * Extracts and merges adjacent highlighted spans across the TipTap document.
 */
export function extractHighlightsSummary(doc: unknown): HighlightSnippet[] {
  if (!isValidTipTapDoc(doc)) {
    return [];
  }

  const snippets: HighlightSnippet[] = [];

  function walkBlock(node: TipTapNode) {
    if (Array.isArray(node.content) && node.content.some((c) => c.type === 'text')) {
      let activeColor: string | null = null;
      let activeLabel = '';
      let buffer = '';

      const flush = () => {
        const cleaned = buffer.trim();
        if (cleaned && activeColor) {
          snippets.push({
            id: `hl-${snippets.length}`,
            color: activeColor,
            label: activeLabel,
            text: cleaned,
          });
        }
        activeColor = null;
        activeLabel = '';
        buffer = '';
      };

      for (const child of node.content) {
        if (child.type !== 'text' || typeof child.text !== 'string') {
          flush();
          if (child.type && Array.isArray(child.content)) {
            walkBlock(child);
          }
          continue;
        }

        const hlMark = child.marks?.find((m) => m.type === 'highlight');
        if (!hlMark) {
          flush();
          continue;
        }

        const meta = resolveHighlightMeta(hlMark.attrs?.color);
        if (activeColor === meta.color) {
          buffer += child.text;
        } else {
          flush();
          activeColor = meta.color;
          activeLabel = meta.label;
          buffer = child.text;
        }
      }

      flush();
      return;
    }

    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walkBlock(child);
      }
    }
  }

  walkBlock(doc);
  return snippets;
}
