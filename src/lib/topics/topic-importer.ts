import type { ZodIssue } from 'zod';
import { repairLatexBackslashesInJson } from '@/lib/courses/course-json-doctor';
import { extractPlainTextFromLessonDoc } from '@/lib/courses/extract-formulas';
import {
  cleanRawAiText,
  type ImportHighlightName,
  normalizeSmartQuotesAndCommas,
} from '@/lib/import-schema';
import { parseInlineMarkdownToTipTap } from '@/lib/import-to-tiptap';
import type { JsonDoctorDiagnostic, JsonSnippetLine } from '@/lib/json-doctor';
import type { CalloutTone } from '@/lib/report-constants';
import type { TipTapMark, TipTapNode } from '@/lib/tiptap-utils';
import {
  MultiStudySectionImportSchema,
  type StudySectionImport,
  type StudyTopicImport,
  StudyTopicImportSchema,
  SUPPORTED_TOPIC_BLOCK_TYPES,
  type TopicBlockInput,
} from '@/lib/topics/topic-import-schema';
import type { TopicAiMode } from '@/lib/topics/topic-prompts';
import type {
  ReportReferenceItem,
  StudyCheckQuestionItem,
} from '@/types';

const HIGHLIGHT_HEX: Record<ImportHighlightName, string> = {
  yellow: '#FEF08A',
  green: '#BBF7D0',
  blue: '#BFDBFE',
  rose: '#FECDD3',
};

const CALLOUT_MAP: Record<'info' | 'warning' | 'takeaway' | 'example', CalloutTone> = {
  info: 'info',
  warning: 'warning',
  takeaway: 'key',
  example: 'example',
};

function makeId(prefix = 'sec'): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export interface ConvertedStudySectionPayload {
  title: string;
  tldr: string;
  contentJson: TipTapNode;
  plainText: string;
  keyTakeaways: string[];
  quickCheck: StudyCheckQuestionItem[];
  references: ReportReferenceItem[];
}

export interface ConvertedStudyTopicPayload {
  title: string;
  description: string;
  category: string;
  tags: string[];
  sections: ConvertedStudySectionPayload[];
}

function convertTopicBlockToTipTap(
  block: TopicBlockInput,
  refMap: Map<string, { ref: ReportReferenceItem; num: number }>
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
          attrs: { color: HIGHLIGHT_HEX[block.highlight] },
        });
      }
      const inlineNodes = parseInlineMarkdownToTipTap(block.text, baseMarks);
      if (Array.isArray(block.refKeys) && block.refKeys.length > 0) {
        const seen = new Set<string>();
        for (const k of block.refKeys) {
          if (seen.has(k)) continue;
          const mapped = refMap.get(k);
          if (!mapped) continue;
          seen.add(k);
          inlineNodes.push({ type: 'text', text: ' ' });
          inlineNodes.push({
            type: 'text',
            text: `[${mapped.num}]`,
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
          content: [{ type: 'text', text: block.title, marks: [{ type: 'bold' }] }],
        });
      }
      children.push({
        type: 'paragraph',
        attrs: { dir: 'auto' },
        content: parseInlineMarkdownToTipTap(block.text),
      });
      return {
        type: 'callout',
        attrs: { tone: CALLOUT_MAP[block.variant ?? 'info'] },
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
      return { type: 'blockquote', attrs: { dir: 'auto' }, content: children };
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

    case 'table': {
      const headerRow: TipTapNode = {
        type: 'tableRow',
        content: block.headers.map((h) => ({
          type: 'tableHeader',
          content: [
            {
              type: 'paragraph',
              attrs: { dir: 'auto' },
              content: parseInlineMarkdownToTipTap(h),
            },
          ],
        })),
      };
      const bodyRows: TipTapNode[] = block.rows.map((r) => ({
        type: 'tableRow',
        content: block.headers.map((_, colIdx) => ({
          type: 'tableCell',
          content: [
            {
              type: 'paragraph',
              attrs: { dir: 'auto' },
              content: parseInlineMarkdownToTipTap(r[colIdx] ?? ''),
            },
          ],
        })),
      }));
      return { type: 'table', content: [headerRow, ...bodyRows] };
    }

    case 'code':
      return {
        type: 'codeBlock',
        attrs: { language: block.language ?? null },
        content: [{ type: 'text', text: block.code }],
      };

    case 'formula':
      return {
        type: 'formulaBlock',
        attrs: {
          id: makeId('f'),
          nameAr: block.nameAr,
          nameEn: block.nameEn ?? '',
          latex: block.latex,
          variables: block.variables ?? [],
          practicalMeaning: block.practicalMeaning ?? '',
        },
      };

    case 'divider':
      return { type: 'horizontalRule' };
  }
}

export function convertStudySectionImportToPayload(
  imported: StudySectionImport,
  existingRefs: ReportReferenceItem[] = []
): ConvertedStudySectionPayload {
  const now = new Date().toISOString();
  const mergedRefs: ReportReferenceItem[] = [...existingRefs];
  const refMap = new Map<string, { ref: ReportReferenceItem; num: number }>();

  for (const r of imported.references ?? []) {
    const created: ReportReferenceItem = {
      id: makeId('ref'),
      title: r.title,
      url: r.url,
      type: r.type ?? 'article',
      summary: r.summary,
      createdAt: now,
    };
    mergedRefs.push(created);
    refMap.set(r.key, { ref: created, num: mergedRefs.length });
  }

  const contentJson: TipTapNode = {
    type: 'doc',
    content: imported.blocks.map((b) => convertTopicBlockToTipTap(b, refMap)),
  };

  return {
    title: imported.title,
    tldr: imported.tldr ?? '',
    contentJson,
    plainText: extractPlainTextFromLessonDoc(contentJson) || imported.title,
    keyTakeaways: imported.keyTakeaways ?? [],
    quickCheck: (imported.quickCheck ?? []).map((q) => ({
      id: makeId('qc'),
      question: q.question,
      answer: q.answer,
    })),
    references: mergedRefs,
  };
}

export function appendConvertedSectionToExisting(
  existingDoc: TipTapNode,
  existingTakeaways: string[],
  existingCheck: StudyCheckQuestionItem[],
  existingRefs: ReportReferenceItem[],
  incoming: ConvertedStudySectionPayload
): Omit<ConvertedStudySectionPayload, 'title' | 'tldr'> {
  const baseNodes = Array.isArray(existingDoc.content)
    ? [...existingDoc.content]
    : [];
  const addedNodes = Array.isArray(incoming.contentJson.content)
    ? incoming.contentJson.content
    : [];

  const headingDivider: TipTapNode[] = incoming.title
    ? [
        { type: 'horizontalRule' },
        {
          type: 'heading',
          attrs: { level: 2, dir: 'auto' },
          content: [{ type: 'text', text: incoming.title }],
        },
      ]
    : [{ type: 'horizontalRule' }];

  const contentJson: TipTapNode = {
    type: 'doc',
    content:
      baseNodes.length > 0
        ? [...baseNodes, ...headingDivider, ...addedNodes]
        : addedNodes,
  };

  return {
    contentJson,
    plainText: extractPlainTextFromLessonDoc(contentJson),
    keyTakeaways: Array.from(
      new Set([...existingTakeaways, ...incoming.keyTakeaways])
    ),
    quickCheck: [...existingCheck, ...incoming.quickCheck],
    references: [...existingRefs, ...incoming.references],
  };
}

/**
 * Converts clean Markdown pasted straight from Gemini (headings, bold/italic/code,
 * fenced code blocks, GFM tables, quotes, bullets, numbered lists, rules) into TipTap JSON.
 */
export function parseMarkdownChunkToTipTap(markdown: string): {
  contentJson: TipTapNode;
  plainText: string;
  autoTldr: string;
} {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const nodes: TipTapNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block ```lang
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim() || null;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      nodes.push({
        type: 'codeBlock',
        attrs: { language: lang },
        content: [{ type: 'text', text: codeLines.join('\n') }],
      });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      nodes.push({ type: 'horizontalRule' });
      i += 1;
      continue;
    }

    // Markdown Heading (#, ##, ###, ####)
    const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      const lvl = Math.min(3, hMatch[1].length) as 1 | 2 | 3;
      const cleanHeading = hMatch[2].replace(/\*\*/g, '').trim();
      nodes.push({
        type: 'heading',
        attrs: { level: lvl, dir: 'auto' },
        content: [{ type: 'text', text: cleanHeading }],
      });
      i += 1;
      continue;
    }

    // Markdown Table (header | ... + separator | --- |)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1].trim())
    ) {
      const splitCells = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = splitCells(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitCells(lines[i]));
        i += 1;
      }
      nodes.push({
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: headers.map((h) => ({
              type: 'tableHeader',
              content: [
                {
                  type: 'paragraph',
                  attrs: { dir: 'auto' },
                  content: parseInlineMarkdownToTipTap(h),
                },
              ],
            })),
          },
          ...rows.map((r) => ({
            type: 'tableRow',
            content: headers.map((_, colIdx) => ({
              type: 'tableCell',
              content: [
                {
                  type: 'paragraph',
                  attrs: { dir: 'auto' },
                  content: parseInlineMarkdownToTipTap(r[colIdx] ?? ''),
                },
              ],
            })),
          })),
        ],
      });
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith('> ')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      nodes.push({
        type: 'blockquote',
        attrs: { dir: 'auto' },
        content: qLines
          .filter(Boolean)
          .map((line) => ({
            type: 'paragraph',
            attrs: { dir: 'auto' },
            content: parseInlineMarkdownToTipTap(line),
          })),
      });
      continue;
    }

    // Bullet List (- , * , • )
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, '').trim());
        i += 1;
      }
      nodes.push({
        type: 'bulletList',
        content: items.map((item) => ({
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
      });
      continue;
    }

    // Ordered List (1. , 1- , 1) )
    if (/^\d+[.)-]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)-]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)-]\s+/, '').trim());
        i += 1;
      }
      nodes.push({
        type: 'orderedList',
        content: items.map((item) => ({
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
      });
      continue;
    }

    // Regular Paragraph (merge contiguous non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('> ') &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)-]\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    const merged = paraLines.join(' ');
    if (merged) {
      nodes.push({
        type: 'paragraph',
        attrs: { dir: 'auto' },
        content: parseInlineMarkdownToTipTap(merged),
      });
    }
  }

  const contentJson: TipTapNode = {
    type: 'doc',
    content:
      nodes.length > 0
        ? nodes
        : [{ type: 'paragraph', attrs: { dir: 'auto' } }],
  };
  const plainText = extractPlainTextFromLessonDoc(contentJson);

  // Build concise auto-TLDR from first meaningful paragraph
  const firstPara = plainText
    .split(/\n+/)
    .map((s) => s.trim())
    .find((s) => s.length >= 20);
  const autoTldr = firstPara
    ? firstPara.length > 220
      ? `${firstPara.slice(0, 217).trim()}...`
      : firstPara
    : '';

  return { contentJson, plainText, autoTldr };
}

/**
 * Splits a raw Markdown response copied directly from Gemini into a structured Topic + Sub-Topics.
 * Supports splitting at `## ` headings (with `### ` fallback) OR keeping as a single section.
 */
export function parseGeminiMarkdownToTopicPayload(
  rawMarkdown: string,
  options: {
    fallbackTitle?: string;
    splitByHeadings: boolean;
  }
): ConvertedStudyTopicPayload {
  const normalized = rawMarkdown.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');

  // Extract top-level H1 title if present at top
  let topicTitle = options.fallbackTitle?.trim() || '';
  let bodyStartIdx = 0;

  for (let idx = 0; idx < Math.min(lines.length, 6); idx += 1) {
    const t = lines[idx].trim();
    if (!t) continue;
    const h1 = /^#\s+(.+)$/.exec(t);
    if (h1) {
      topicTitle = h1[1].replace(/\*\*/g, '').trim();
      bodyStartIdx = idx + 1;
      break;
    }
    break;
  }

  const bodyLines = lines.slice(bodyStartIdx);
  if (!topicTitle) {
    const firstNonEmpty =
      bodyLines.find((l) => l.trim().length > 0)?.trim() ?? 'موضوع مذاكرة جديد';
    topicTitle = firstNonEmpty
      .replace(/^#+\s*/, '')
      .replace(/\*\*/g, '')
      .slice(0, 90);
  }

  // Decide heading delimiter level (`## ` preferred, fallback to `### ` if >= 2 exist)
  const countMatches = (regex: RegExp) => {
    let insideCode = false;
    let count = 0;
    for (const l of bodyLines) {
      if (l.trim().startsWith('```')) {
        insideCode = !insideCode;
        continue;
      }
      if (!insideCode && regex.test(l.trim())) count += 1;
    }
    return count;
  };

  let splitRegex: RegExp | null = null;
  if (options.splitByHeadings) {
    if (countMatches(/^##\s+.+/) >= 1) {
      splitRegex = /^##\s+(.+)$/;
    } else if (countMatches(/^###\s+.+/) >= 2) {
      splitRegex = /^###\s+(.+)$/;
    }
  }

  const rawSections: Array<{ title: string; body: string }> = [];
  let introLines: string[] = [];

  if (splitRegex) {
    let currentTitle: string | null = null;
    let currentLines: string[] = [];
    let insideCode = false;

    for (const line of bodyLines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        insideCode = !insideCode;
      }
      const match = !insideCode ? splitRegex.exec(trimmed) : null;
      if (match) {
        if (currentTitle) {
          rawSections.push({
            title: currentTitle,
            body: currentLines.join('\n').trim(),
          });
        }
        currentTitle = match[1].replace(/\*\*/g, '').trim();
        currentLines = [];
      } else if (currentTitle) {
        currentLines.push(line);
      } else {
        introLines.push(line);
      }
    }

    if (currentTitle) {
      rawSections.push({
        title: currentTitle,
        body: currentLines.join('\n').trim(),
      });
    }
  } else {
    rawSections.push({
      title: topicTitle,
      body: bodyLines.join('\n').trim(),
    });
  }

  const introClean = introLines.join('\n').trim();
  const description = introClean
    ? introClean.replace(/[#*_`>]/g, '').trim().slice(0, 260)
    : '';

  // If intro had substantial content (>280 chars), keep it as a crisp first "مقدمة ونظرة عامة" section
  if (splitRegex && introClean.length > 280) {
    rawSections.unshift({
      title: 'مقدمة ونظرة عامة',
      body: introClean,
    });
  }

  const sections: ConvertedStudySectionPayload[] = rawSections
    .filter((s) => s.title.trim())
    .map((sec) => {
      const parsed = parseMarkdownChunkToTipTap(sec.body || sec.title);
      return {
        title: sec.title,
        tldr: parsed.autoTldr,
        contentJson: parsed.contentJson,
        plainText: parsed.plainText,
        keyTakeaways: [],
        quickCheck: [],
        references: [],
      };
    });

  if (sections.length === 0) {
    const fallbackParsed = parseMarkdownChunkToTipTap(normalized);
    sections.push({
      title: topicTitle,
      tldr: fallbackParsed.autoTldr,
      contentJson: fallbackParsed.contentJson,
      plainText: fallbackParsed.plainText,
      keyTakeaways: [],
      quickCheck: [],
      references: [],
    });
  }

  return {
    title: topicTitle,
    description:
      description || sections[0]?.tldr || 'موضوع مذاكرة مستورد من Gemini.',
    category: 'عام',
    tags: [],
    sections,
  };
}

export interface TopicAnalysisResult {
  detectedFormat: 'empty' | 'json' | 'markdown';
  status: 'empty' | 'valid' | 'fixable' | 'syntax_error' | 'schema_error';
  topicPayload?: ConvertedStudyTopicPayload;
  sectionsPayload?: ConvertedStudySectionPayload[];
  fixedJson?: string;
  autoFixesApplied: string[];
  autoFixesAvailable: string[];
  diagnostics: JsonDoctorDiagnostic[];
  snippetLines: JsonSnippetLine[];
  repairPrompt: string;
}

function looksLikeJsonInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return true;
  if (/```(?:json|JSON)\s*\r?\n?\s*\{/.test(trimmed)) return true;
  if (/"sections"\s*:|"blocks"\s*:|"keyTakeaways"\s*:/.test(trimmed)) return true;
  return false;
}

function mapZodIssues(issues: ZodIssue[]): JsonDoctorDiagnostic[] {
  return issues.slice(0, 12).map((issue, idx) => ({
    id: `topic-zod-${idx}`,
    kind: 'schema',
    path: issue.path.map(String).join('.') || 'root',
    arabicTitle: issue.path.map(String).join(' ← ') || 'جذر البيانات',
    arabicDetail:
      issue.code === 'invalid_union'
        ? `نوع البلوك غير مدعوم — الأنواع المدعومة: ${SUPPORTED_TOPIC_BLOCK_TYPES.join(', ')}`
        : issue.message,
  }));
}

function buildTopicRepairPrompt(
  rawJson: string,
  diagnostics: JsonDoctorDiagnostic[]
): string {
  const errs = diagnostics
    .map((d, i) => `${i + 1}. [${d.arabicTitle}]: ${d.arabicDetail}`)
    .join('\n');
  const snippet =
    rawJson.length > 12000
      ? `${rawJson.slice(0, 12000)}\n... [مقصوص للطول]`
      : rawJson;
  return `كان في أخطاء في كود الـ JSON الخاص بموضوع المذاكرة:

${errs}

صلّح الأخطاء دي فقط بدون حذف المحتوى، واكتب double backslash لأي LaTeX زي \`\\\\frac{A}{B}\`، ورجّعلي الـ JSON السليم بالكامل داخل \`\`\`json ... \`\`\` بدون كلام إضافي:

\`\`\`json
${snippet}
\`\`\``;
}

/**
 * Unified Dual-Mode Analyzer:
 * - Automatically detects JSON vs direct Gemini Markdown copy-paste.
 * - For JSON: runs Smart JSON Doctor (auto-fixes quotes, trailing commas, LaTeX backslashes, Arabic diagnostics + repair prompt).
 * - For direct Gemini Markdown: parses headings, tables, code, bold, lists into clean Sub-Topics immediately!
 */
export function analyzeGeminiTopicPaste(
  rawInput: string,
  mode: TopicAiMode,
  options: {
    fallbackTitle?: string;
    splitMarkdownByHeadings: boolean;
  }
): TopicAnalysisResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      detectedFormat: 'empty',
      status: 'empty',
      autoFixesApplied: [],
      autoFixesAvailable: [],
      diagnostics: [],
      snippetLines: [],
      repairPrompt: '',
    };
  }

  // Path A: Direct Gemini Markdown / Plain Text Copy-Paste!
  if (!looksLikeJsonInput(trimmed)) {
    const convertedTopic = parseGeminiMarkdownToTopicPayload(trimmed, {
      fallbackTitle: options.fallbackTitle,
      splitByHeadings:
        mode === 'deep_dive_section' ? false : options.splitMarkdownByHeadings,
    });
    return {
      detectedFormat: 'markdown',
      status: 'valid',
      topicPayload: convertedTopic,
      sectionsPayload: convertedTopic.sections,
      autoFixesApplied: [
        options.splitMarkdownByHeadings &&
        mode !== 'deep_dive_section' &&
        convertedTopic.sections.length > 1
          ? `تم اكتشاف رد Gemini (Markdown) وتقسيمه تلقائيًا إلى ${convertedTopic.sections.length} أجزاء فرعية`
          : 'تم اكتشاف رد Gemini (Markdown) وتنسيقه تلقائيًا',
      ],
      autoFixesAvailable: [],
      diagnostics: [],
      snippetLines: [],
      repairPrompt: '',
    };
  }

  // Path B: Structured JSON -> Smart JSON Doctor
  const { candidate, hadMarkdownFence, hadConversationalWrapper } =
    cleanRawAiText(trimmed);
  const autoFixesApplied: string[] = [];
  if (hadMarkdownFence) {
    autoFixesApplied.push('تمت إزالة علامات الكود (```json) تلقائيًا');
  }
  if (hadConversationalWrapper) {
    autoFixesApplied.push('تم استخراج الـ JSON وتجاهل النص المحيط');
  }

  const latexFix = repairLatexBackslashesInJson(candidate);
  const normalized = normalizeSmartQuotesAndCommas(latexFix.text);

  const availableFixes: string[] = [];
  if (latexFix.fixedCount > 0) {
    availableFixes.push(`إصلاح علامات LaTeX (${latexFix.fixedCount} علامة \\)`);
  }
  if (/[\u201C\u201D\u201E\u201F\u2018\u2019]/.test(candidate)) {
    availableFixes.push('تحويل علامات التنصيص المائلة إلى قياسية');
  }
  if (/,\s*[}\]]/.test(candidate)) {
    availableFixes.push('إزالة الفواصل الزائدة (Trailing Commas)');
  }

  const validateParsed = (
    parsedObj: unknown
  ):
    | {
        ok: true;
        topicPayload?: ConvertedStudyTopicPayload;
        sectionsPayload: ConvertedStudySectionPayload[];
      }
    | { ok: false; issues: ZodIssue[] } => {
    if (mode === 'generate_topic') {
      const res = StudyTopicImportSchema.safeParse(parsedObj);
      if (!res.success) return { ok: false, issues: res.error.issues };
      const topicData: StudyTopicImport = res.data;
      const sectionsPayload = topicData.sections.map((s) =>
        convertStudySectionImportToPayload(s)
      );
      return {
        ok: true,
        topicPayload: {
          title: topicData.title,
          description: topicData.description,
          category: topicData.category,
          tags: topicData.tags,
          sections: sectionsPayload,
        },
        sectionsPayload,
      };
    }

    const res = MultiStudySectionImportSchema.safeParse(parsedObj);
    if (!res.success) return { ok: false, issues: res.error.issues };
    const sectionsPayload = res.data.sections.map((s) =>
      convertStudySectionImportToPayload(s)
    );
    return { ok: true, sectionsPayload };
  };

  // Pass 1: strict parse if no quick fixes needed
  let parseError: unknown = null;
  if (availableFixes.length === 0) {
    try {
      const obj = JSON.parse(candidate);
      const val = validateParsed(obj);
      if (val.ok) {
        return {
          detectedFormat: 'json',
          status: 'valid',
          topicPayload: val.topicPayload,
          sectionsPayload: val.sectionsPayload,
          autoFixesApplied,
          autoFixesAvailable: [],
          diagnostics: [],
          snippetLines: [],
          repairPrompt: '',
        };
      }
      const diags = mapZodIssues(val.issues);
      return {
        detectedFormat: 'json',
        status: 'schema_error',
        autoFixesApplied,
        autoFixesAvailable: [],
        diagnostics: diags,
        snippetLines: [],
        repairPrompt: buildTopicRepairPrompt(candidate, diags),
      };
    } catch (err) {
      parseError = err;
    }
  }

  // Pass 2: Try fixed JSON
  try {
    const obj = JSON.parse(normalized);
    const val = validateParsed(obj);
    if (val.ok) {
      return {
        detectedFormat: 'json',
        status: 'fixable',
        topicPayload: val.topicPayload,
        sectionsPayload: val.sectionsPayload,
        fixedJson: JSON.stringify(obj, null, 2),
        autoFixesApplied,
        autoFixesAvailable: availableFixes,
        diagnostics: [],
        snippetLines: [],
        repairPrompt: '',
      };
    }
    const diags = mapZodIssues(val.issues);
    return {
      detectedFormat: 'json',
      status: 'schema_error',
      autoFixesApplied: [...autoFixesApplied, ...availableFixes],
      autoFixesAvailable: [],
      diagnostics: diags,
      snippetLines: [],
      repairPrompt: buildTopicRepairPrompt(normalized, diags),
    };
  } catch (err) {
    parseError = parseError ?? err;
  }

  const msg = parseError instanceof Error ? parseError.message : 'Syntax error';
  const diag: JsonDoctorDiagnostic = {
    id: 'topic-syntax',
    kind: 'syntax',
    path: 'JSON',
    arabicTitle: 'خطأ في بنية كود الـ JSON',
    arabicDetail: `تعذر قراءة الـ JSON (${msg}). انسخ برومبت التصليح بالأسفل ليصححه Gemini.`,
  };
  return {
    detectedFormat: 'json',
    status: 'syntax_error',
    autoFixesApplied,
    autoFixesAvailable: [],
    diagnostics: [diag],
    snippetLines: [],
    repairPrompt: buildTopicRepairPrompt(candidate, [diag]),
  };
}
