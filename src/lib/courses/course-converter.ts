import {
  checkJournalBalance,
  formatAccountingNumber,
} from '@/lib/courses/course-constants';
import type {
  BlueprintLessonInput,
  CourseBlueprintImport,
  LessonBlockInput,
  LessonCalloutVariant,
  SingleLessonImport,
  UnitWithLessonsImport,
} from '@/lib/courses/course-import-schema';
import {
  extractFormulasFromTipTapDoc,
  extractPlainTextFromLessonDoc,
} from '@/lib/courses/extract-formulas';
import type { ImportHighlightName, ImportNoteColorName } from '@/lib/import-schema';
import { parseInlineMarkdownToTipTap } from '@/lib/import-to-tiptap';
import type { CalloutTone } from '@/lib/report-constants';
import type { TipTapMark, TipTapNode } from '@/lib/tiptap-utils';
import type {
  ExtractedFormulaItem,
  LessonQuizItem,
  LessonStudyStatus,
  ReportNoteItem,
  ReportReferenceItem,
  TeachingPrepItem,
} from '@/types';

const HIGHLIGHT_HEX_MAP: Record<ImportHighlightName, string> = {
  yellow: '#FEF08A',
  green: '#BBF7D0',
  blue: '#BFDBFE',
  rose: '#FECDD3',
};

const NOTE_COLOR_HEX_MAP: Record<ImportNoteColorName, string> = {
  yellow: '#FEF3C7',
  green: '#CCFBF1',
  blue: '#DBEAFE',
  rose: '#FCE7F3',
};

const CALLOUT_VARIANT_MAP: Record<LessonCalloutVariant, CalloutTone> = {
  info: 'info',
  warning: 'warning',
  takeaway: 'key',
  example: 'example',
  youtube_tip: 'youtube_tip',
};

function makeUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `cl-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface RefMappingEntry {
  ref: ReportReferenceItem;
  citationNumber: number;
}

function buildLessonRefLookup(
  importedRefs: SingleLessonImport['references'],
  existingRefs: ReportReferenceItem[]
): {
  keyMap: Map<string, RefMappingEntry>;
  mergedRefs: ReportReferenceItem[];
} {
  const keyMap = new Map<string, RefMappingEntry>();
  const mergedRefs = [...existingRefs];
  const now = new Date().toISOString();

  for (const item of importedRefs) {
    const normUrl = item.url.trim().toLowerCase();
    const normTitle = item.title.trim().toLowerCase();

    const foundIdx = mergedRefs.findIndex(
      (r) =>
        (normUrl && r.url.trim().toLowerCase() === normUrl) ||
        r.title.trim().toLowerCase() === normTitle
    );

    if (foundIdx !== -1) {
      keyMap.set(item.key, {
        ref: mergedRefs[foundIdx],
        citationNumber: foundIdx + 1,
      });
      continue;
    }

    const created: ReportReferenceItem = {
      id: makeUuid(),
      title: item.title,
      url: item.url,
      type: item.type ?? 'article',
      summary: item.summary,
      createdAt: now,
    };
    mergedRefs.push(created);
    keyMap.set(item.key, {
      ref: created,
      citationNumber: mergedRefs.length,
    });
  }

  return { keyMap, mergedRefs };
}

function convertLessonBlockToTipTapNode(
  block: LessonBlockInput,
  refMap: Map<string, RefMappingEntry>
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

    case 'formula':
      return {
        type: 'formulaBlock',
        attrs: {
          id: makeUuid(),
          nameAr: block.nameAr,
          nameEn: block.nameEn ?? '',
          latex: block.latex,
          variables: block.variables ?? [],
          practicalMeaning: block.practicalMeaning ?? '',
        },
      };

    case 'journalEntry':
      return {
        type: 'journalEntryBlock',
        attrs: {
          title: block.title,
          date: block.date ?? '',
          description: block.description ?? '',
          lines: block.lines,
          explanation: block.explanation ?? '',
        },
      };

    case 'workedExample':
      return {
        type: 'workedExampleBlock',
        attrs: {
          title: block.title,
          given: block.given ?? [],
          required: block.required ?? '',
          steps: block.steps,
          finalAnswer: block.finalAnswer,
          accountingInsight: block.accountingInsight ?? '',
        },
      };

    case 'financialTable':
      return {
        type: 'financialTableBlock',
        attrs: {
          title: block.title,
          variant: block.variant ?? 'statement',
          headers: block.headers,
          rows: block.rows,
          footnote: block.footnote ?? '',
        },
      };

    case 'divider':
      return { type: 'horizontalRule' };
  }
}

export interface ConvertedLessonPayload {
  title: string;
  summary: string;
  studyStatus: LessonStudyStatus;
  contentJson: TipTapNode;
  plainText: string;
  extractedFormulas: ExtractedFormulaItem[];
  quiz: LessonQuizItem[];
  teachingPrep: TeachingPrepItem;
  references: ReportReferenceItem[];
  notes: ReportNoteItem[];
}

/**
 * Deterministically converts a validated Lesson JSON import into Part 1 TipTap JSON,
 * extracted formulas, plain text, interactive quiz items, teaching cues, references, and notes.
 */
export function convertLessonImportToPayload(
  imported: SingleLessonImport | BlueprintLessonInput,
  existingReferences: ReportReferenceItem[] = []
): ConvertedLessonPayload {
  const { keyMap, mergedRefs } = buildLessonRefLookup(
    imported.references ?? [],
    existingReferences
  );

  const blocks = imported.blocks ?? [];
  const docContent: TipTapNode[] =
    blocks.length > 0
      ? blocks.map((b) => convertLessonBlockToTipTapNode(b, keyMap))
      : imported.summary
      ? [
          {
            type: 'paragraph',
            attrs: { dir: 'auto' },
            content: parseInlineMarkdownToTipTap(imported.summary),
          },
        ]
      : [{ type: 'paragraph', attrs: { dir: 'auto' } }];

  const contentJson: TipTapNode = {
    type: 'doc',
    content: docContent,
  };

  const extractedFormulas = extractFormulasFromTipTapDoc(contentJson);
  const plainText =
    extractPlainTextFromLessonDoc(contentJson) || imported.summary || imported.title;

  const quiz: LessonQuizItem[] = (imported.quiz ?? []).map((q) => {
    const maxIdx = Math.max(0, q.options.length - 1);
    return {
      id: makeUuid(),
      question: q.question,
      options: q.options,
      correctIndex: Math.min(Math.max(0, q.correctIndex), maxIdx),
      explanation: q.explanation ?? '',
      lastAnswerIndex: null,
    };
  });

  const now = new Date().toISOString();
  const notes: ReportNoteItem[] = (imported.notes ?? []).map((n) => ({
    id: makeUuid(),
    quote: n.quote ?? '',
    noteText: n.noteText,
    color: NOTE_COLOR_HEX_MAP[n.color ?? 'yellow'],
    createdAt: now,
    updatedAt: now,
  }));

  const studyStatus: LessonStudyStatus =
    'studyStatus' in imported && imported.studyStatus
      ? imported.studyStatus
      : 'not_started';

  return {
    title: imported.title,
    summary: imported.summary ?? '',
    studyStatus,
    contentJson,
    plainText,
    extractedFormulas,
    quiz,
    teachingPrep: imported.teachingPrep ?? {},
    references: mergedRefs,
    notes,
  };
}

/**
 * Merges imported lesson blocks & extras cleanly onto an existing Lesson's TipTap document.
 */
export function appendLessonImportToExisting(
  existingDoc: TipTapNode,
  existingRefs: ReportReferenceItem[],
  existingNotes: ReportNoteItem[],
  existingQuiz: LessonQuizItem[],
  existingPrep: TeachingPrepItem,
  imported: SingleLessonImport
): Omit<ConvertedLessonPayload, 'title' | 'summary' | 'studyStatus'> {
  const converted = convertLessonImportToPayload(imported, existingRefs);
  const baseNodes = Array.isArray(existingDoc.content)
    ? [...existingDoc.content]
    : [];
  const addedNodes = Array.isArray(converted.contentJson.content)
    ? converted.contentJson.content
    : [];

  const mergedContent: TipTapNode[] =
    baseNodes.length > 0 && addedNodes.length > 0
      ? [...baseNodes, { type: 'horizontalRule' }, ...addedNodes]
      : [...baseNodes, ...addedNodes];

  const contentJson: TipTapNode = {
    type: 'doc',
    content:
      mergedContent.length > 0
        ? mergedContent
        : [{ type: 'paragraph', attrs: { dir: 'auto' } }],
  };

  return {
    contentJson,
    plainText: extractPlainTextFromLessonDoc(contentJson),
    extractedFormulas: extractFormulasFromTipTapDoc(contentJson),
    quiz: [...existingQuiz, ...converted.quiz],
    teachingPrep: {
      hook: existingPrep.hook || converted.teachingPrep.hook,
      realLifeAnalogy:
        existingPrep.realLifeAnalogy || converted.teachingPrep.realLifeAnalogy,
      visualSlideIdeas: Array.from(
        new Set([
          ...(existingPrep.visualSlideIdeas ?? []),
          ...(converted.teachingPrep.visualSlideIdeas ?? []),
        ])
      ),
      commonMistakes: Array.from(
        new Set([
          ...(existingPrep.commonMistakes ?? []),
          ...(converted.teachingPrep.commonMistakes ?? []),
        ])
      ),
      scriptNotes: [existingPrep.scriptNotes, converted.teachingPrep.scriptNotes]
        .filter(Boolean)
        .join('\n\n'),
      estimatedMinutes:
        existingPrep.estimatedMinutes ?? converted.teachingPrep.estimatedMinutes,
    },
    references: converted.references,
    notes: [...converted.notes, ...existingNotes],
  };
}

/**
 * Inspects every `journalEntry` block across imported lessons to flag unbalanced debits/credits.
 */
export function detectAccountingWarnings(
  payload:
    | { mode: 'single_lesson'; data: SingleLessonImport }
    | { mode: 'unit_with_lessons'; data: UnitWithLessonsImport }
    | { mode: 'course_blueprint'; data: CourseBlueprintImport }
): string[] {
  const warnings: string[] = [];

  const inspectLesson = (lessonTitle: string, blocks: LessonBlockInput[]) => {
    for (const block of blocks) {
      if (block.type !== 'journalEntry') continue;
      const balance = checkJournalBalance(block.lines);
      if (!balance.balanced) {
        warnings.push(
          `تنبيه محاسبي: قيد اليومية «${block.title}» في درس «${lessonTitle}» غير متزن (المدين ${formatAccountingNumber(balance.totalDebit)} والدائن ${formatAccountingNumber(balance.totalCredit)} — فرق: ${formatAccountingNumber(balance.diff)}).`
        );
      }
    }
  };

  if (payload.mode === 'single_lesson') {
    inspectLesson(payload.data.title, payload.data.blocks);
  } else {
    for (const unit of payload.data.units) {
      for (const lesson of unit.lessons) {
        inspectLesson(lesson.title, lesson.blocks ?? []);
      }
    }
  }

  return warnings;
}
