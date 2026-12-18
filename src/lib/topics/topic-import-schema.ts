import { z } from 'zod';
import { ImportReferenceSchema } from '@/lib/import-schema';

export const SUPPORTED_TOPIC_BLOCK_TYPES = [
  'heading',
  'paragraph',
  'callout',
  'quote',
  'bulletList',
  'orderedList',
  'table',
  'code',
  'formula',
  'divider',
] as const;

const TopicHeadingBlockSchema = z.object({
  type: z.literal('heading'),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)], {
    error: 'مستوى العنوان (level) يجب أن يكون 1 أو 2 أو 3',
  }),
  text: z.string({ error: 'نص العنوان مطلوب' }).trim().min(1),
});

const TopicParagraphBlockSchema = z.object({
  type: z.literal('paragraph'),
  text: z.string({ error: 'نص الفقرة مطلوب' }).trim().min(1),
  highlight: z
    .enum(['yellow', 'green', 'blue', 'rose'])
    .nullish()
    .transform((v) => v ?? undefined),
  refKeys: z
    .array(z.string().trim().min(1))
    .max(20)
    .nullish()
    .transform((v) => v ?? undefined),
});

const TopicCalloutBlockSchema = z.object({
  type: z.literal('callout'),
  variant: z
    .enum(['info', 'warning', 'takeaway', 'example'])
    .optional()
    .default('info'),
  title: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  text: z.string({ error: 'نص الصندوق التوضيحي مطلوب' }).trim().min(1),
});

const TopicQuoteBlockSchema = z.object({
  type: z.literal('quote'),
  text: z.string({ error: 'نص الاقتباس مطلوب' }).trim().min(1),
  attribution: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v ? v : undefined)),
});

const TopicListBlockSchema = z.object({
  type: z.enum(['bulletList', 'orderedList']),
  items: z
    .array(z.string({ error: 'عنصر القائمة يجب أن يكون نصًا' }).trim().min(1))
    .min(1, 'يجب أن تحتوي القائمة على عنصر واحد على الأقل'),
});

const TopicTableBlockSchema = z.object({
  type: z.literal('table'),
  headers: z
    .array(
      z
        .union([z.string(), z.number(), z.boolean()])
        .transform((h) => String(h).trim())
    )
    .min(1, 'الجدول يحتاج عمودًا واحدًا على الأقل'),
  rows: z
    .array(
      z.array(
        z
          .union([z.string(), z.number(), z.boolean(), z.null()])
          .transform((c) => (c === null ? '' : String(c)))
      )
    )
    .default([]),
});

const TopicCodeBlockSchema = z.object({
  type: z.literal('code'),
  language: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  code: z.string({ error: 'محتوى الكود مطلوب' }).min(1),
});

const TopicFormulaBlockSchema = z.object({
  type: z.literal('formula'),
  nameAr: z.string({ error: 'اسم المعادلة مطلوب' }).trim().min(2).max(240),
  nameEn: z
    .string()
    .trim()
    .max(240)
    .nullish()
    .transform((v) => v ?? ''),
  latex: z.string({ error: 'صيغة المعادلة (latex) مطلوبة' }).trim().min(1),
  variables: z
    .array(
      z.object({
        symbol: z.string().trim().min(1).max(80),
        meaning: z.string().trim().min(1).max(400),
      })
    )
    .max(25)
    .nullish()
    .transform((v) => v ?? []),
  practicalMeaning: z
    .string()
    .trim()
    .max(1200)
    .nullish()
    .transform((v) => v ?? ''),
});

const TopicDividerBlockSchema = z.object({
  type: z.literal('divider'),
});

export const TopicBlockSchema = z.discriminatedUnion(
  'type',
  [
    TopicHeadingBlockSchema,
    TopicParagraphBlockSchema,
    TopicCalloutBlockSchema,
    TopicQuoteBlockSchema,
    TopicListBlockSchema,
    TopicTableBlockSchema,
    TopicCodeBlockSchema,
    TopicFormulaBlockSchema,
    TopicDividerBlockSchema,
  ],
  {
    error: `نوع البلوك غير مدعوم — الأنواع المدعومة: ${SUPPORTED_TOPIC_BLOCK_TYPES.join(', ')}`,
  }
);

export const StudyCheckImportItemSchema = z.object({
  question: z.string({ error: 'السؤال مطلوب' }).trim().min(2).max(800),
  answer: z.string({ error: 'الإجابة مطلوبة' }).trim().min(1).max(2000),
});

export const StudySectionImportSchema = z.object({
  title: z
    .string({ error: 'عنوان الجزء الفرعي (title) مطلوب' })
    .trim()
    .min(2, 'عنوان الجزء الفرعي يجب أن لا يقل عن حرفين')
    .max(260),
  tldr: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v ?? ''),
  blocks: z
    .array(TopicBlockSchema, {
      error: 'يجب تضمين مصفوفة blocks لشرح الجزء الفرعي',
    })
    .min(1, 'يجب أن يحتوي الجزء الفرعي على فقرة أو عنصر واحد على الأقل'),
  keyTakeaways: z
    .array(z.string().trim().min(1).max(500))
    .max(20)
    .nullish()
    .transform((v) => v ?? []),
  quickCheck: z
    .array(StudyCheckImportItemSchema)
    .max(15)
    .nullish()
    .transform((v) => v ?? []),
  references: z
    .array(ImportReferenceSchema)
    .max(50)
    .nullish()
    .transform((v) => v ?? []),
});

export const StudyTopicImportSchema = z.preprocess(
  (val) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      return {
        ...obj,
        sections: obj.sections ?? obj.subtopics ?? obj.parts ?? obj.topics,
      };
    }
    return val;
  },
  z.object({
    title: z
      .string({ error: 'عنوان الموضوع الرئيسي (title) مطلوب' })
      .trim()
      .min(2, 'عنوان الموضوع يجب أن لا يقل عن حرفين')
      .max(240),
    description: z
      .string()
      .trim()
      .max(2000)
      .nullish()
      .transform((v) => v ?? ''),
    category: z
      .string()
      .trim()
      .max(80)
      .nullish()
      .transform((v) => v || 'عام'),
    tags: z
      .array(z.string().trim().min(1).max(40))
      .max(25)
      .nullish()
      .transform((v) => v ?? []),
    sections: z
      .array(StudySectionImportSchema, {
        error: 'يجب تضمين مصفوفة sections تحتوي على الأجزاء الفرعية للموضوع',
      })
      .min(1, 'يجب أن يحتوي الموضوع على جزء فرعي واحد على الأقل'),
  })
);

export const MultiStudySectionImportSchema = z.preprocess(
  (val) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      if (Array.isArray(obj.sections)) {
        return { sections: obj.sections };
      }
      if (Array.isArray(obj.subtopics)) {
        return { sections: obj.subtopics };
      }
      return { sections: [obj] };
    }
    return val;
  },
  z.object({
    sections: z
      .array(StudySectionImportSchema, {
        error: 'يجب تضمين جزء فرعي واحد على الأقل',
      })
      .min(1),
  })
);

export type TopicBlockInput = z.infer<typeof TopicBlockSchema>;
export type StudySectionImport = z.infer<typeof StudySectionImportSchema>;
export type StudyTopicImport = z.infer<typeof StudyTopicImportSchema>;
export type MultiStudySectionImport = z.infer<
  typeof MultiStudySectionImportSchema
>;
