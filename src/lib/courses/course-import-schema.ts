import { z } from 'zod';
import { ImportNoteSchema, ImportReferenceSchema } from '@/lib/import-schema';

export type LessonCalloutVariant =
  | 'info'
  | 'warning'
  | 'takeaway'
  | 'example'
  | 'youtube_tip';

export const SUPPORTED_LESSON_BLOCK_TYPES = [
  'heading',
  'paragraph',
  'callout',
  'quote',
  'bulletList',
  'orderedList',
  'formula',
  'journalEntry',
  'workedExample',
  'financialTable',
  'divider',
] as const;

const FiniteNumberSchema = z.preprocess(
  (v) => {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'string') {
      const cleaned = v.replace(/,/g, '').trim();
      const parsed = Number(cleaned);
      return Number.isFinite(parsed) ? parsed : NaN;
    }
    return v;
  },
  z
    .number({ error: 'القيمة المالية يجب أن تكون رقمًا صحيحًا' })
    .finite('القيمة المالية يجب أن تكون رقمًا صالحًا')
    .min(0, 'مبلغ القيد (مدين/دائن) لا يمكن أن يكون سالبًا')
);

const HeadingLessonBlockSchema = z.object({
  type: z.literal('heading'),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)], {
    error: 'مستوى العنوان (level) يجب أن يكون 1 أو 2 أو 3',
  }),
  text: z
    .string({ error: 'نص العنوان (text) مطلوب' })
    .trim()
    .min(1, 'نص العنوان لا يمكن أن يكون فارغًا'),
});

const ParagraphLessonBlockSchema = z.object({
  type: z.literal('paragraph'),
  text: z
    .string({ error: 'نص الفقرة (text) مطلوب' })
    .trim()
    .min(1, 'نص الفقرة لا يمكن أن يكون فارغًا'),
  highlight: z
    .enum(['yellow', 'green', 'blue', 'rose'], {
      error:
        'لون التمييز (highlight) يجب أن يكون yellow أو green أو blue أو rose',
    })
    .nullish()
    .transform((v) => v ?? undefined),
  refKeys: z
    .array(z.string().trim().min(1))
    .max(20)
    .nullish()
    .transform((v) => v ?? undefined),
});

const CalloutLessonBlockSchema = z.object({
  type: z.literal('callout'),
  variant: z
    .enum(['info', 'warning', 'takeaway', 'example', 'youtube_tip'], {
      error:
        'نوع الصندوق (variant) يجب أن يكون info أو warning أو takeaway أو example أو youtube_tip',
    })
    .optional()
    .default('info'),
  title: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  text: z
    .string({ error: 'نص الصندوق التوضيحي (text) مطلوب' })
    .trim()
    .min(1, 'نص الصندوق التوضيحي لا يمكن أن يكون فارغًا'),
});

const QuoteLessonBlockSchema = z.object({
  type: z.literal('quote'),
  text: z
    .string({ error: 'نص الاقتباس (text) مطلوب' })
    .trim()
    .min(1, 'نص الاقتباس لا يمكن أن يكون فارغًا'),
  attribution: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v ? v : undefined)),
});

const ListLessonBlockSchema = z.object({
  type: z.enum(['bulletList', 'orderedList']),
  items: z
    .array(
      z
        .string({ error: 'كل عنصر في القائمة يجب أن يكون نصًا' })
        .trim()
        .min(1, 'عنصر القائمة لا يمكن أن يكون فارغًا')
    )
    .min(1, 'يجب أن تحتوي القائمة على عنصر واحد على الأقل'),
});

const FormulaVariableImportSchema = z.object({
  symbol: z
    .string({ error: 'رمز المتغير (symbol) مطلوب' })
    .trim()
    .min(1, 'رمز المتغير لا يمكن أن يكون فارغًا')
    .max(80),
  meaning: z
    .string({ error: 'شرح المتغير (meaning) مطلوب' })
    .trim()
    .min(1, 'شرح المتغير لا يمكن أن يكون فارغًا')
    .max(400),
});

const FormulaLessonBlockSchema = z.object({
  type: z.literal('formula'),
  nameAr: z
    .string({ error: 'اسم المعادلة بالعربي (nameAr) مطلوب' })
    .trim()
    .min(2, 'اسم المعادلة يجب أن لا يقل عن حرفين')
    .max(240),
  nameEn: z
    .string()
    .trim()
    .max(240)
    .nullish()
    .transform((v) => v ?? ''),
  latex: z
    .string({ error: 'صيغة المعادلة (latex) مطلوبة' })
    .trim()
    .min(1, 'صيغة المعادلة (latex) لا يمكن أن تكون فارغة')
    .max(2000),
  variables: z
    .array(FormulaVariableImportSchema)
    .max(30)
    .nullish()
    .transform((v) => v ?? []),
  practicalMeaning: z
    .string()
    .trim()
    .max(1500)
    .nullish()
    .transform((v) => v ?? ''),
});

const JournalLineImportSchema = z.object({
  account: z
    .string({ error: 'اسم الحساب (account) مطلوب في سطر القيد' })
    .trim()
    .min(1, 'اسم الحساب لا يمكن أن يكون فارغًا')
    .max(200),
  debit: FiniteNumberSchema.optional().default(0),
  credit: FiniteNumberSchema.optional().default(0),
  note: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((v) => (v ? v : undefined)),
});

const JournalEntryLessonBlockSchema = z.object({
  type: z.literal('journalEntry'),
  title: z
    .string({ error: 'عنوان قيد اليومية (title) مطلوب' })
    .trim()
    .min(2, 'عنوان القيد مطلوب')
    .max(240),
  description: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => v ?? ''),
  date: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  lines: z
    .array(JournalLineImportSchema, {
      error: 'قيد اليومية يجب أن يحتوي على مصفوفة سطور (lines)',
    })
    .min(2, 'قيد اليومية يجب أن يحتوي على طرفين (سطرين) على الأقل'),
  explanation: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v ?? ''),
});

const WorkedExampleStepImportSchema = z.object({
  title: z
    .string({ error: 'عنوان الخطوة (title) مطلوب' })
    .trim()
    .min(1, 'عنوان الخطوة مطلوب')
    .max(240),
  calculation: z
    .string()
    .trim()
    .max(600)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  latex: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  explanation: z
    .string()
    .trim()
    .max(1500)
    .nullish()
    .transform((v) => v ?? ''),
});

const WorkedExampleLessonBlockSchema = z.object({
  type: z.literal('workedExample'),
  title: z
    .string({ error: 'عنوان المثال المحلول (title) مطلوب' })
    .trim()
    .min(2, 'عنوان المثال المحلول مطلوب')
    .max(240),
  given: z
    .array(z.string().trim().min(1).max(500))
    .max(25)
    .nullish()
    .transform((v) => v ?? []),
  required: z
    .string()
    .trim()
    .max(800)
    .nullish()
    .transform((v) => v ?? ''),
  steps: z
    .array(WorkedExampleStepImportSchema, {
      error: 'المثال المحلول يجب أن يحتوي على خطوات حل (steps)',
    })
    .min(1, 'المثال المحلول يجب أن يحتوي على خطوة واحدة على الأقل'),
  finalAnswer: z
    .string({ error: 'الإجابة النهائية (finalAnswer) مطلوبة' })
    .trim()
    .min(1, 'الإجابة النهائية (finalAnswer) مطلوبة')
    .max(1000),
  accountingInsight: z
    .string()
    .trim()
    .max(1500)
    .nullish()
    .transform((v) => (v ? v : undefined)),
});

const FinancialTableRowImportSchema = z.object({
  cells: z
    .array(
      z
        .union([z.string(), z.number(), z.boolean(), z.null()])
        .transform((c) => (c === null ? '' : String(c))),
      { error: 'كل صف في الجدول المالي يجب أن يحتوي على مصفوفة cells' }
    )
    .min(1, 'الصف في الجدول المالي لا يمكن أن يكون فارغًا'),
  rowType: z
    .enum(['normal', 'subtotal', 'total'], {
      error: 'نوع الصف (rowType) يجب أن يكون normal أو subtotal أو total',
    })
    .nullish()
    .transform((v) => v ?? 'normal'),
});

const FinancialTableLessonBlockSchema = z.object({
  type: z.literal('financialTable'),
  title: z
    .string({ error: 'عنوان الجدول المالي (title) مطلوب' })
    .trim()
    .min(2, 'عنوان الجدول المالي مطلوب')
    .max(240),
  variant: z
    .enum(['statement', 't_account', 'comparison'], {
      error:
        'نوع الجدول المالي (variant) يجب أن يكون statement أو t_account أو comparison',
    })
    .optional()
    .default('statement'),
  headers: z
    .array(
      z
        .union([z.string(), z.number(), z.boolean()])
        .transform((h) => String(h).trim())
    )
    .min(1, 'مصفوفة الأعمدة (headers) مطلوبة')
    .max(12),
  rows: z
    .array(FinancialTableRowImportSchema, {
      error: 'مصفوفة الصفوف (rows) مطلوبة في الجدول المالي',
    })
    .min(1, 'الجدول المالي يجب أن يحتوي على صف واحد على الأقل'),
  footnote: z
    .string()
    .trim()
    .max(600)
    .nullish()
    .transform((v) => (v ? v : undefined)),
});

const DividerLessonBlockSchema = z.object({
  type: z.literal('divider'),
});

export const LessonBlockSchema = z.discriminatedUnion(
  'type',
  [
    HeadingLessonBlockSchema,
    ParagraphLessonBlockSchema,
    CalloutLessonBlockSchema,
    QuoteLessonBlockSchema,
    ListLessonBlockSchema,
    FormulaLessonBlockSchema,
    JournalEntryLessonBlockSchema,
    WorkedExampleLessonBlockSchema,
    FinancialTableLessonBlockSchema,
    DividerLessonBlockSchema,
  ],
  {
    error: `نوع البلوك غير مدعوم — الأنواع المدعومة: ${SUPPORTED_LESSON_BLOCK_TYPES.join(', ')}`,
  }
);

export const LessonQuizImportItemSchema = z.object({
  question: z
    .string({ error: 'نص سؤال الاختبار (question) مطلوب' })
    .trim()
    .min(2, 'نص السؤال قصير جدًا')
    .max(800),
  options: z
    .array(
      z.string({ error: 'الاختيارات يجب أن تكون نصوصًا' }).trim().min(1)
    )
    .min(2, 'السؤال يجب أن يحتوي على خيارين على الأقل')
    .max(6, 'الحد الأقصى للخيارات هو 6'),
  correctIndex: z
    .number({ error: 'رقم الإجابة الصحيحة (correctIndex) مطلوب كرقم يبدأ من 0' })
    .int('correctIndex يجب أن يكون رقمًا صحيحًا')
    .min(0, 'correctIndex يبدأ من 0')
    .max(5),
  explanation: z
    .string()
    .trim()
    .max(1500)
    .nullish()
    .transform((v) => v ?? ''),
});

export const TeachingPrepImportSchema = z.object({
  hook: z
    .string()
    .trim()
    .max(1500)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  realLifeAnalogy: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  visualSlideIdeas: z
    .array(z.string().trim().min(1).max(500))
    .max(20)
    .nullish()
    .transform((v) => v ?? []),
  commonMistakes: z
    .array(z.string().trim().min(1).max(500))
    .max(20)
    .nullish()
    .transform((v) => v ?? []),
  scriptNotes: z
    .string()
    .trim()
    .max(12000)
    .nullish()
    .transform((v) => (v ? v : undefined)),
  estimatedMinutes: z
    .number()
    .int()
    .min(1)
    .max(300)
    .nullish()
    .transform((v) => (typeof v === 'number' ? v : undefined)),
});

export const SingleLessonImportSchema = z.object({
  title: z
    .string({ error: 'عنوان الدرس (title) مطلوب' })
    .trim()
    .min(2, 'عنوان الدرس يجب أن لا يقل عن حرفين')
    .max(260),
  summary: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v ?? ''),
  studyStatus: z
    .enum(['not_started', 'studying', 'mastered', 'ready_to_film', 'filmed'])
    .nullish()
    .transform((v) => v ?? 'not_started'),
  blocks: z
    .array(LessonBlockSchema, {
      error: 'يجب تضمين مصفوفة blocks تحتوي على عناصر وشرح الدرس',
    })
    .min(1, 'يجب أن يحتوي الدرس على عنصر (block) واحد على الأقل'),
  quiz: z
    .array(LessonQuizImportItemSchema)
    .max(50)
    .nullish()
    .transform((v) => v ?? []),
  teachingPrep: TeachingPrepImportSchema.nullish().transform((v) => v ?? {}),
  references: z
    .array(ImportReferenceSchema)
    .max(100)
    .nullish()
    .transform((v) => v ?? []),
  notes: z
    .array(ImportNoteSchema)
    .max(200)
    .nullish()
    .transform((v) => v ?? []),
});

const UnitEntrySchema = z.preprocess(
  (val) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      return {
        ...obj,
        unitTitle: obj.unitTitle ?? obj.title,
        unitDescription: obj.unitDescription ?? obj.description,
      };
    }
    return val;
  },
  z.object({
    unitTitle: z
      .string({ error: 'عنوان الوحدة (unitTitle) مطلوب' })
      .trim()
      .min(2, 'عنوان الوحدة يجب أن لا يقل عن حرفين')
      .max(240),
    unitDescription: z
      .string()
      .trim()
      .max(1500)
      .nullish()
      .transform((v) => v ?? ''),
    lessons: z
      .array(SingleLessonImportSchema, {
        error: 'كل وحدة يجب أن تحتوي على مصفوفة دروس (lessons)',
      })
      .min(1, 'يجب أن تحتوي الوحدة على درس واحد على الأقل'),
  })
);

export const UnitWithLessonsImportSchema = z.preprocess(
  (val) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      if (Array.isArray(obj.units)) {
        return { units: obj.units };
      }
      return { units: [obj] };
    }
    return val;
  },
  z.object({
    units: z
      .array(UnitEntrySchema, {
        error: 'يجب تضمين وحدة واحدة على الأقل مع دروسها',
      })
      .min(1, 'يجب تضمين وحدة واحدة على الأقل'),
  })
);

const BlueprintLessonSchema = z.object({
  title: z
    .string({ error: 'عنوان الدرس (title) مطلوب' })
    .trim()
    .min(2, 'عنوان الدرس يجب أن لا يقل عن حرفين')
    .max(260),
  summary: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v ?? ''),
  blocks: z
    .array(LessonBlockSchema)
    .nullish()
    .transform((v) => v ?? []),
  quiz: z
    .array(LessonQuizImportItemSchema)
    .max(50)
    .nullish()
    .transform((v) => v ?? []),
  teachingPrep: TeachingPrepImportSchema.nullish().transform((v) => v ?? {}),
  references: z
    .array(ImportReferenceSchema)
    .max(100)
    .nullish()
    .transform((v) => v ?? []),
  notes: z
    .array(ImportNoteSchema)
    .max(200)
    .nullish()
    .transform((v) => v ?? []),
});

const BlueprintUnitSchema = z.preprocess(
  (val) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      return {
        ...obj,
        unitTitle: obj.unitTitle ?? obj.title,
        unitDescription: obj.unitDescription ?? obj.description,
      };
    }
    return val;
  },
  z.object({
    unitTitle: z
      .string({ error: 'عنوان الوحدة (unitTitle) مطلوب' })
      .trim()
      .min(2, 'عنوان الوحدة مطلوب')
      .max(240),
    unitDescription: z
      .string()
      .trim()
      .max(1500)
      .nullish()
      .transform((v) => v ?? ''),
    lessons: z
      .array(BlueprintLessonSchema, {
        error: 'كل وحدة في مخطط الكورس يجب أن تحتوي على مصفوفة دروس (lessons)',
      })
      .min(1, 'يجب أن تحتوي الوحدة على درس واحد على الأقل'),
  })
);

export const CourseBlueprintImportSchema = z.object({
  title: z
    .string({ error: 'عنوان الكورس (title) مطلوب' })
    .trim()
    .min(2, 'عنوان الكورس يجب أن لا يقل عن حرفين')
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
    .transform((v) => v || 'محاسبة مالية'),
  level: z
    .enum(['beginner', 'intermediate', 'advanced'], {
      error: 'مستوى الكورس (level) يجب أن يكون beginner أو intermediate أو advanced',
    })
    .nullish()
    .transform((v) => v ?? 'beginner'),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(25)
    .nullish()
    .transform((v) => v ?? []),
  youtubeTarget: z
    .boolean()
    .nullish()
    .transform((v) => v ?? true),
  units: z
    .array(BlueprintUnitSchema, {
      error: 'مخطط الكورس يجب أن يحتوي على مصفوفة الوحدات (units)',
    })
    .min(1, 'يجب أن يحتوي الكورس على وحدة واحدة على الأقل'),
});

export type LessonBlockInput = z.infer<typeof LessonBlockSchema>;
export type SingleLessonImport = z.infer<typeof SingleLessonImportSchema>;
export type UnitWithLessonsImport = z.infer<typeof UnitWithLessonsImportSchema>;
export type CourseBlueprintImport = z.infer<typeof CourseBlueprintImportSchema>;
export type BlueprintLessonInput = z.infer<typeof BlueprintLessonSchema>;
