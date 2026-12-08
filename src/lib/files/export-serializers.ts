import type { ImportBlock, ResearchImport } from '@/lib/import-schema';
import { splitReportIntoSections } from '@/lib/export/section-splitter';
import { countWordsFast } from '@/lib/files/read-text-file';
import { CALLOUT_TONE_META, REPORT_STATUS_META, type CalloutTone } from '@/lib/report-constants';
import { resolveInitialTipTapDoc, type TipTapMark, type TipTapNode } from '@/lib/tiptap-utils';
import type { ReportItem } from '@/types';

export interface TextExportOptions {
  folderName?: string | null;
  includeMetadata?: boolean;
  includeSummary?: boolean;
  includeDecision?: boolean;
  includeNotes?: boolean;
  includeRecall?: boolean;
  includeReferences?: boolean;
  sectionIds?: string[];
}

export function sanitizeExportFilename(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .trim()
    .slice(0, 72);
  return cleaned || 'تقرير-بحثي';
}

export function estimateExportPageCount(
  report: ReportItem,
  doc?: TipTapNode
): number {
  const targetDoc =
    doc ?? resolveInitialTipTapDoc(report.contentJson, report.plainText);
  const rawTxt = renderDocNodesToTxt(targetDoc.content ?? []);
  const words = countWordsFast(rawTxt);
  const extrasWeight =
    (report.structuredSummary ? 180 : 0) +
    (report.notes?.length ?? 0) * 35 +
    (report.references?.length ?? 0) * 28 +
    (report.attachments?.length ?? 0) * 75;
  return Math.max(1, Math.ceil((words + extrasWeight) / 300));
}

function getTargetExportNodes(report: ReportItem, sectionIds?: string[]): TipTapNode[] {
  const fullDoc = resolveInitialTipTapDoc(report.contentJson, report.plainText);
  if (!sectionIds || sectionIds.length === 0) {
    return Array.isArray(fullDoc.content) ? fullDoc.content : [];
  }
  const sections = splitReportIntoSections(fullDoc);
  const idSet = new Set(sectionIds);
  const selectedNodes: TipTapNode[] = [];
  for (const sec of sections) {
    if (idSet.has(sec.id)) {
      selectedNodes.push(...sec.nodes);
    }
  }
  return selectedNodes;
}

function collectNodeInlineText(node: TipTapNode): string {
  if (typeof node.text === 'string') return node.text;
  if (!Array.isArray(node.content)) return '';
  return node.content.map(collectNodeInlineText).join('');
}

function collectNodeMarkdownInline(node: TipTapNode): string {
  if (typeof node.text === 'string') {
    let text = node.text;
    const marks: TipTapMark[] = Array.isArray(node.marks) ? node.marks : [];
    const hasCode = marks.some((m) => m.type === 'code');
    if (hasCode) {
      text = `\`${text}\``;
    } else {
      if (marks.some((m) => m.type === 'bold')) text = `**${text}**`;
      if (marks.some((m) => m.type === 'italic')) text = `*${text}*`;
    }
    const linkMark = marks.find((m) => m.type === 'link');
    const href = typeof linkMark?.attrs?.href === 'string' ? linkMark.attrs.href : '';
    if (href && !href.startsWith('#ref-')) {
      text = `[${text}](${href})`;
    }
    return text;
  }
  if (!Array.isArray(node.content)) return '';
  return node.content.map(collectNodeMarkdownInline).join('');
}

function renderDocNodesToTxt(nodes: TipTapNode[]): string {
  const blocks: string[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level ?? 1);
        const text = collectNodeInlineText(node).trim();
        if (!text) break;
        if (level === 1) {
          blocks.push(`=== ${text} ===`);
        } else if (level === 2) {
          blocks.push(`--- ${text} ---`);
        } else {
          blocks.push(`• ${text}`);
        }
        break;
      }

      case 'paragraph': {
        const text = collectNodeInlineText(node).trim();
        if (text) blocks.push(text);
        break;
      }

      case 'bulletList': {
        const lines: string[] = [];
        for (const item of node.content ?? []) {
          const itemText = (item.content ?? [])
            .map(collectNodeInlineText)
            .join(' ')
            .trim();
          if (itemText) lines.push(`  • ${itemText}`);
        }
        if (lines.length > 0) blocks.push(lines.join('\n'));
        break;
      }

      case 'orderedList': {
        const lines: string[] = [];
        let num = 1;
        for (const item of node.content ?? []) {
          const itemText = (item.content ?? [])
            .map(collectNodeInlineText)
            .join(' ')
            .trim();
          if (itemText) {
            lines.push(`  ${num}. ${itemText}`);
            num += 1;
          }
        }
        if (lines.length > 0) blocks.push(lines.join('\n'));
        break;
      }

      case 'blockquote': {
        const text = (node.content ?? [])
          .map(collectNodeInlineText)
          .filter(Boolean)
          .join('\n')
          .trim();
        if (text) blocks.push(`« ${text} »`);
        break;
      }

      case 'callout': {
        const tone = (node.attrs?.tone as CalloutTone) ?? 'info';
        const label = CALLOUT_TONE_META[tone]?.label ?? 'ملاحظة';
        const inner = (node.content ?? [])
          .map(collectNodeInlineText)
          .filter(Boolean)
          .join('\n')
          .trim();
        if (inner) blocks.push(`[${label}]\n${inner}`);
        break;
      }

      case 'table': {
        const rowLines: string[] = [];
        for (const row of node.content ?? []) {
          const cells = (row.content ?? []).map((cell) =>
            (cell.content ?? []).map(collectNodeInlineText).join(' ').trim()
          );
          rowLines.push(`| ${cells.join(' | ')} |`);
        }
        if (rowLines.length > 0) blocks.push(rowLines.join('\n'));
        break;
      }

      case 'codeBlock': {
        const code = collectNodeInlineText(node).trimEnd();
        const lang =
          typeof node.attrs?.language === 'string' && node.attrs.language
            ? ` (${node.attrs.language})`
            : '';
        if (code) blocks.push(`[كود${lang}]\n${code}\n[/كود]`);
        break;
      }

      case 'horizontalRule':
        blocks.push('----------------------------------------');
        break;

      case 'image': {
        const label =
          (typeof node.attrs?.title === 'string' && node.attrs.title) ||
          (typeof node.attrs?.alt === 'string' && node.attrs.alt) ||
          'صورة';
        blocks.push(`[صورة مرفقة: ${label}]`);
        break;
      }

      default: {
        const text = collectNodeInlineText(node).trim();
        if (text) blocks.push(text);
        break;
      }
    }
  }

  return blocks.join('\n\n');
}

export function serializeReportToTxt(
  report: ReportItem,
  options: TextExportOptions = {}
): string {
  const {
    folderName = null,
    includeMetadata = true,
    includeSummary = true,
    includeDecision = true,
    includeNotes = true,
    includeRecall = true,
    includeReferences = true,
    sectionIds,
  } = options;

  const sectionsOut: string[] = [];
  const divider = '========================================';

  if (includeMetadata) {
    const statusLabel = REPORT_STATUS_META[report.status]?.label ?? report.status;
    const dateStr = new Date(report.updatedAt).toLocaleDateString('ar-EG');
    const headerLines = [
      divider,
      report.title,
      divider,
      `المجلد: ${folderName || 'غير مصنف'} | الحالة: ${statusLabel} | آخر تحديث: ${dateStr}`,
    ];
    if (report.tags.length > 0) {
      headerLines.push(`الوسوم: ${report.tags.map((t) => `#${t}`).join('  ')}`);
    }
    sectionsOut.push(headerLines.join('\n'));
  }

  if (includeSummary) {
    if (report.structuredSummary) {
      const s = report.structuredSummary;
      const lines = ['[ملخص التقرير — الزتونة]', s.tldr];
      if (s.keyPoints.length > 0) {
        lines.push('\nأهم النقاط:');
        s.keyPoints.forEach((p) => lines.push(`  • ${p}`));
      }
      if (s.keyTerms && s.keyTerms.length > 0) {
        lines.push('\nمصطلحات وأرقام مهمة:');
        s.keyTerms.forEach((t) => lines.push(`  - ${t.term}: ${t.meaning}`));
      }
      if (s.actionableTakeaway?.trim()) {
        lines.push(`\nالخلاصة العملية: ${s.actionableTakeaway.trim()}`);
      }
      sectionsOut.push(lines.join('\n'));
    } else if (report.summary.trim()) {
      sectionsOut.push(`[ملخص التقرير]\n${report.summary.trim()}`);
    }
  }

  const targetNodes = getTargetExportNodes(report, sectionIds);
  const bodyTxt = renderDocNodesToTxt(targetNodes);
  if (bodyTxt.trim()) {
    sectionsOut.push(bodyTxt.trim());
  }

  if (includeDecision && report.personalDecision?.trim()) {
    sectionsOut.push(
      `${divider}\n[الخلاصة العملية والقرار]\n${report.personalDecision.trim()}`
    );
  }

  if (includeNotes && report.notes.length > 0) {
    const noteLines = [`${divider}`, `الملاحظات والاقتباسات (${report.notes.length})`];
    report.notes.forEach((n, idx) => {
      const quoteStr = n.quote.trim() ? `«${n.quote.trim()}» -> ` : '';
      noteLines.push(`${idx + 1}. ${quoteStr}${n.noteText.trim()}`);
    });
    sectionsOut.push(noteLines.join('\n'));
  }

  if (includeRecall && (report.recallCards?.length ?? 0) > 0) {
    const recallLines = [
      `${divider}`,
      `أسئلة المراجعة النشطة (${report.recallCards.length})`,
    ];
    report.recallCards.forEach((c, idx) => {
      recallLines.push(`س${idx + 1}: ${c.question}\nج${idx + 1}: ${c.answer}`);
    });
    sectionsOut.push(recallLines.join('\n\n'));
  }

  if (includeReferences && report.references.length > 0) {
    const refLines = [`${divider}`, `المصادر والمراجع (${report.references.length})`];
    report.references.forEach((ref, idx) => {
      refLines.push(
        `[${idx + 1}] ${ref.title}${ref.url ? ` — ${ref.url}` : ''}${
          ref.summary ? `\n    ${ref.summary}` : ''
        }`
      );
    });
    sectionsOut.push(refLines.join('\n'));
  }

  return sectionsOut.join('\n\n') + '\n';
}

export function serializeReportToMarkdown(
  report: ReportItem,
  options: TextExportOptions = {}
): string {
  const {
    folderName = null,
    includeMetadata = true,
    includeSummary = true,
    includeDecision = true,
    includeNotes = true,
    includeRecall = true,
    includeReferences = true,
    sectionIds,
  } = options;

  const chunks: string[] = [];

  if (includeMetadata) {
    const statusLabel = REPORT_STATUS_META[report.status]?.label ?? report.status;
    const metaLines = [`# ${report.title}`, ''];
    metaLines.push(
      `> **المجلد:** ${folderName || 'غير مصنف'} | **الحالة:** ${statusLabel} | **آخر تحديث:** ${new Date(
        report.updatedAt
      ).toLocaleDateString('ar-EG')}`
    );
    if (report.tags.length > 0) {
      metaLines.push(`> **الوسوم:** ${report.tags.map((t) => `\`#${t}\``).join(' ')}`);
    }
    chunks.push(metaLines.join('\n'));
  }

  if (includeSummary) {
    if (report.structuredSummary) {
      const s = report.structuredSummary;
      const lines = ['## ملخص التقرير', '', `**الزتونة:** ${s.tldr}`, ''];
      if (s.keyPoints.length > 0) {
        s.keyPoints.forEach((p) => lines.push(`- ${p}`));
        lines.push('');
      }
      if (s.keyTerms && s.keyTerms.length > 0) {
        lines.push('| المصطلح / الرقم | الشرح |');
        lines.push('| --- | --- |');
        s.keyTerms.forEach((t) => lines.push(`| ${t.term} | ${t.meaning} |`));
        lines.push('');
      }
      if (s.actionableTakeaway?.trim()) {
        lines.push(`> **الخلاصة العملية:** ${s.actionableTakeaway.trim()}`);
      }
      chunks.push(lines.join('\n').trim());
    } else if (report.summary.trim()) {
      chunks.push(`> **ملخص:** ${report.summary.trim()}`);
    }
  }

  const targetNodes = getTargetExportNodes(report, sectionIds);
  const bodyBlocks: string[] = [];

  for (const node of targetNodes) {
    switch (node.type) {
      case 'heading': {
        const level = Math.min(3, Math.max(1, Number(node.attrs?.level ?? 1)));
        const text = collectNodeInlineText(node).trim();
        if (text) bodyBlocks.push(`${'#'.repeat(level)} ${text}`);
        break;
      }
      case 'paragraph': {
        const text = collectNodeMarkdownInline(node).trim();
        if (text) bodyBlocks.push(text);
        break;
      }
      case 'bulletList': {
        const items = (node.content ?? [])
          .map((item) =>
            (item.content ?? []).map(collectNodeMarkdownInline).join(' ').trim()
          )
          .filter(Boolean)
          .map((t) => `- ${t}`);
        if (items.length > 0) bodyBlocks.push(items.join('\n'));
        break;
      }
      case 'orderedList': {
        let i = 1;
        const items = (node.content ?? [])
          .map((item) =>
            (item.content ?? []).map(collectNodeMarkdownInline).join(' ').trim()
          )
          .filter(Boolean)
          .map((t) => `${i++}. ${t}`);
        if (items.length > 0) bodyBlocks.push(items.join('\n'));
        break;
      }
      case 'blockquote': {
        const lines = (node.content ?? [])
          .map(collectNodeMarkdownInline)
          .filter(Boolean)
          .map((l) => `> ${l}`);
        if (lines.length > 0) bodyBlocks.push(lines.join('\n'));
        break;
      }
      case 'callout': {
        const tone = (node.attrs?.tone as CalloutTone) ?? 'info';
        const label = CALLOUT_TONE_META[tone]?.label ?? 'ملاحظة';
        const inner = (node.content ?? [])
          .map(collectNodeMarkdownInline)
          .filter(Boolean)
          .join(' — ');
        if (inner) bodyBlocks.push(`> **[${label}]** ${inner}`);
        break;
      }
      case 'table': {
        const rows = node.content ?? [];
        if (rows.length === 0) break;
        const parsedRows = rows.map((row) =>
          (row.content ?? []).map((cell) =>
            (cell.content ?? [])
              .map(collectNodeMarkdownInline)
              .join(' ')
              .replace(/\|/g, '/')
              .trim()
          )
        );
        const header = parsedRows[0] ?? [];
        if (header.length === 0) break;
        const mdTable = [
          `| ${header.join(' | ')} |`,
          `| ${header.map(() => '---').join(' | ')} |`,
          ...parsedRows.slice(1).map((r) => `| ${r.join(' | ')} |`),
        ];
        bodyBlocks.push(mdTable.join('\n'));
        break;
      }
      case 'codeBlock': {
        const lang =
          typeof node.attrs?.language === 'string' ? node.attrs.language : '';
        const code = collectNodeInlineText(node).trimEnd();
        if (code) bodyBlocks.push(`\`\`\`${lang}\n${code}\n\`\`\``);
        break;
      }
      case 'horizontalRule':
        bodyBlocks.push('---');
        break;
      case 'image': {
        const alt =
          (typeof node.attrs?.alt === 'string' && node.attrs.alt) ||
          (typeof node.attrs?.title === 'string' && node.attrs.title) ||
          'صورة';
        const src = typeof node.attrs?.src === 'string' ? node.attrs.src : '';
        if (/^https?:\/\//i.test(src)) {
          bodyBlocks.push(`![${alt}](${src})`);
        } else {
          bodyBlocks.push(`*[صورة مرفقة: ${alt}]*`);
        }
        break;
      }
      default: {
        const text = collectNodeInlineText(node).trim();
        if (text) bodyBlocks.push(text);
      }
    }
  }

  if (bodyBlocks.length > 0) {
    chunks.push(bodyBlocks.join('\n\n'));
  }

  if (includeDecision && report.personalDecision?.trim()) {
    chunks.push(`## الخلاصة العملية والقرار\n\n${report.personalDecision.trim()}`);
  }

  if (includeNotes && report.notes.length > 0) {
    const noteMd = [
      `## الملاحظات والاقتباسات (${report.notes.length})`,
      '',
      ...report.notes.map((n) =>
        n.quote.trim()
          ? `- **«${n.quote.trim()}»**: ${n.noteText.trim()}`
          : `- ${n.noteText.trim()}`
      ),
    ];
    chunks.push(noteMd.join('\n'));
  }

  if (includeRecall && (report.recallCards?.length ?? 0) > 0) {
    const recMd = [
      `## بطاقات المراجعة النشطة (${report.recallCards.length})`,
      '',
      ...report.recallCards.map(
        (c, idx) => `${idx + 1}. **${c.question}**\n   - ${c.answer}`
      ),
    ];
    chunks.push(recMd.join('\n'));
  }

  if (includeReferences && report.references.length > 0) {
    const refMd = [
      `## المصادر والمراجع (${report.references.length})`,
      '',
      ...report.references.map((r, idx) =>
        r.url
          ? `${idx + 1}. [${r.title}](${r.url})${r.summary ? ` — ${r.summary}` : ''}`
          : `${idx + 1}. ${r.title}${r.summary ? ` — ${r.summary}` : ''}`
      ),
    ];
    chunks.push(refMd.join('\n'));
  }

  return chunks.join('\n\n') + '\n';
}

function mapHighlightHexToName(
  hex?: string
): 'yellow' | 'green' | 'blue' | 'rose' | undefined {
  if (!hex) return undefined;
  const upper = hex.toUpperCase();
  if (upper.includes('FEF08A')) return 'yellow';
  if (upper.includes('BBF7D0')) return 'green';
  if (upper.includes('BFDBFE')) return 'blue';
  if (upper.includes('FECDD3')) return 'rose';
  return 'yellow';
}

function mapNoteHexToName(hex?: string): 'yellow' | 'green' | 'blue' | 'rose' {
  const upper = (hex ?? '').toUpperCase();
  if (upper.includes('BBF') || upper.includes('D1FA') || upper.includes('CCF')) {
    return 'green';
  }
  if (upper.includes('BFD') || upper.includes('E0F')) return 'blue';
  if (upper.includes('FEC') || upper.includes('FFE4')) return 'rose';
  return 'yellow';
}

function mapCalloutToneToVariant(
  tone?: string
): 'info' | 'warning' | 'takeaway' | 'example' {
  if (tone === 'warning') return 'warning';
  if (tone === 'key') return 'takeaway';
  if (tone === 'example') return 'example';
  return 'info';
}

/**
 * Converts any ReportItem cleanly back into a strict ResearchImport-compatible portable JSON payload.
 */
export function serializeReportToPortableJson(report: ReportItem): ResearchImport {
  const doc = resolveInitialTipTapDoc(report.contentJson, report.plainText);
  const refIdToKey = new Map<string, string>();
  const references = report.references.map((r, idx) => {
    const key = `ref-${idx + 1}`;
    refIdToKey.set(r.id, key);
    return {
      key,
      title: r.title,
      url: r.url ?? '',
      type: r.type ?? 'article',
      summary: r.summary ?? '',
    };
  });

  const blocks: ImportBlock[] = [];
  for (const node of doc.content ?? []) {
    switch (node.type) {
      case 'heading': {
        const text = collectNodeInlineText(node).trim();
        if (!text) break;
        const level = Math.min(3, Math.max(1, Number(node.attrs?.level ?? 1))) as
          | 1
          | 2
          | 3;
        blocks.push({ type: 'heading', level, text });
        break;
      }

      case 'paragraph': {
        const refKeys: string[] = [];
        let highlight: 'yellow' | 'green' | 'blue' | 'rose' | undefined;
        const rawSegments: string[] = [];

        for (const child of node.content ?? []) {
          const marks: TipTapMark[] = Array.isArray(child.marks)
            ? child.marks
            : [];
          const linkMark = marks.find((m) => m.type === 'link');
          const refId =
            typeof linkMark?.attrs?.refId === 'string'
              ? linkMark.attrs.refId
              : '';
          if (refId && refIdToKey.has(refId)) {
            const key = refIdToKey.get(refId)!;
            if (!refKeys.includes(key)) refKeys.push(key);
            // Skip repeating auto-appended citation marker text `[1]`
            if (/^\[\d+\]$/.test((child.text ?? '').trim())) {
              continue;
            }
          }

          if (!highlight) {
            const hlMark = marks.find((m) => m.type === 'highlight');
            const hlColor =
              typeof hlMark?.attrs?.color === 'string'
                ? hlMark.attrs.color
                : undefined;
            highlight = mapHighlightHexToName(hlColor);
          }

          if (typeof child.text === 'string') {
            let txt = child.text;
            if (marks.some((m) => m.type === 'code')) txt = `\`${txt}\``;
            else {
              if (marks.some((m) => m.type === 'bold')) txt = `**${txt}**`;
              if (marks.some((m) => m.type === 'italic')) txt = `*${txt}*`;
            }
            rawSegments.push(txt);
          }
        }

        const joined = rawSegments.join('').trim();
        if (joined) {
          blocks.push({
            type: 'paragraph',
            text: joined,
            highlight,
            textColor: undefined,
            refKeys,
          });
        }
        break;
      }

      case 'callout': {
        const children = node.content ?? [];
        const first = children[0];
        const firstMarks = first?.content?.[0]?.marks ?? [];
        const hasBoldTitle =
          children.length > 1 &&
          firstMarks.some((m) => m.type === 'bold');

        const title = hasBoldTitle ? collectNodeInlineText(first).trim() : '';
        const bodyNodes = hasBoldTitle ? children.slice(1) : children;
        const text = bodyNodes
          .map(collectNodeInlineText)
          .filter(Boolean)
          .join('\n')
          .trim();

        if (text || title) {
          blocks.push({
            type: 'callout',
            variant: mapCalloutToneToVariant(
              typeof node.attrs?.tone === 'string' ? node.attrs.tone : undefined
            ),
            title,
            text: text || title,
          });
        }
        break;
      }

      case 'blockquote': {
        const text = (node.content ?? [])
          .map(collectNodeInlineText)
          .filter(Boolean)
          .join('\n')
          .trim();
        if (text) {
          blocks.push({ type: 'quote', text, attribution: '' });
        }
        break;
      }

      case 'table': {
        const rows = node.content ?? [];
        if (rows.length === 0) break;
        const parsed = rows.map((r) =>
          (r.content ?? []).map((cell) =>
            (cell.content ?? []).map(collectNodeInlineText).join(' ').trim()
          )
        );
        const headers = parsed[0] ?? [];
        if (headers.length > 0) {
          blocks.push({
            type: 'table',
            headers: headers.map((h) => h || 'عمود'),
            rows: parsed.slice(1),
          });
        }
        break;
      }

      case 'codeBlock': {
        const code = collectNodeInlineText(node).trimEnd();
        const language =
          typeof node.attrs?.language === 'string' ? node.attrs.language : '';
        if (code) {
          blocks.push({ type: 'code', language, code });
        }
        break;
      }

      case 'horizontalRule':
        blocks.push({ type: 'divider' });
        break;

      case 'image': {
        const src = typeof node.attrs?.src === 'string' ? node.attrs.src : '';
        const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt : '';
        const title =
          typeof node.attrs?.title === 'string' ? node.attrs.title : alt;
        if (/^https?:\/\//i.test(src)) {
          blocks.push({ type: 'image', url: src, alt, caption: title });
        } else if (title || alt) {
          blocks.push({
            type: 'callout',
            variant: 'info',
            title: 'صورة مرفقة محليًا',
            text: title || alt,
          });
        }
        break;
      }

      case 'bulletList':
      case 'orderedList': {
        const items = (node.content ?? [])
          .map((li) =>
            (li.content ?? []).map(collectNodeMarkdownInline).join(' ').trim()
          )
          .filter(Boolean);
        if (items.length > 0) {
          blocks.push({ type: node.type, items });
        }
        break;
      }
    }
  }

  if (blocks.length === 0) {
    blocks.push({
      type: 'paragraph',
      text: report.summary.trim() || report.title,
      highlight: undefined,
      textColor: undefined,
      refKeys: [],
    });
  }

  const portableAttachments = report.attachments
    .filter(
      (att) =>
        (att.kind === 'image_link' ||
          att.kind === 'pdf_link' ||
          att.kind === 'video_link') &&
        Boolean(att.externalUrl && /^https?:\/\//i.test(att.externalUrl))
    )
    .map((att) => ({
      kind: att.kind as 'image_link' | 'pdf_link' | 'video_link',
      title: att.title,
      externalUrl: att.externalUrl!,
      caption: att.caption ?? '',
    }));

  const payload: ResearchImport = {
    title: report.title,
    summary: report.summary ?? '',
    tags: report.tags ?? [],
    status: report.status,
    references,
    attachments: portableAttachments,
    blocks,
    notes: report.notes.map((n) => ({
      quote: n.quote ?? '',
      noteText: n.noteText,
      color: mapNoteHexToName(n.color),
    })),
    recallCards: (report.recallCards ?? []).map((c) => ({
      question: c.question,
      answer: c.answer,
    })),
    personalDecision: report.personalDecision ?? '',
    ...(report.structuredSummary
      ? {
          structuredSummary: {
            tldr: report.structuredSummary.tldr,
            keyPoints: report.structuredSummary.keyPoints ?? [],
            keyTerms: report.structuredSummary.keyTerms ?? [],
            actionableTakeaway:
              report.structuredSummary.actionableTakeaway ?? '',
            style: report.structuredSummary.style,
            updatedAt: report.structuredSummary.updatedAt,
          },
        }
      : {}),
  };

  return payload;
}

export function serializeReportToPortableJsonString(report: ReportItem): string {
  return JSON.stringify(serializeReportToPortableJson(report), null, 2);
}

export function createExportFileBlob(params: {
  content: string;
  mimeType: string;
  addUtf8Bom?: boolean;
}): Blob {
  const parts = params.addUtf8Bom ? ['\uFEFF', params.content] : [params.content];
  return new Blob(parts, { type: params.mimeType });
}

export function downloadExportedTextFile(params: {
  filename: string;
  content: string;
  mimeType: string;
  addUtf8Bom?: boolean;
}): void {
  const blob = createExportFileBlob(params);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = params.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function canShareFilesNatively(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const sample = new File(['x'], 'sample.txt', { type: 'text/plain' });
    return navigator.canShare({ files: [sample] });
  } catch {
    return false;
  }
}

export async function shareExportedTextFile(params: {
  filename: string;
  title: string;
  content: string;
  mimeType: string;
  addUtf8Bom?: boolean;
}): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canShareFilesNatively()) {
    return 'unsupported';
  }
  const blob = createExportFileBlob(params);
  const file = new File([blob], params.filename, { type: params.mimeType });
  if (!navigator.canShare?.({ files: [file] })) {
    return 'unsupported';
  }
  try {
    await navigator.share({
      title: params.title,
      files: [file],
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
