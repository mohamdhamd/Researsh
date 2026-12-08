import { z } from 'zod';
import { StructuredSummaryRecordSchema } from '@/lib/validators';

export type ImportHighlightName = 'yellow' | 'green' | 'blue' | 'rose';
export type ImportTextColorName =
  | 'default'
  | 'accent'
  | 'muted'
  | 'danger'
  | 'success';
export type ImportCalloutVariant = 'info' | 'warning' | 'takeaway' | 'example';
export type ImportNoteColorName = 'yellow' | 'green' | 'blue' | 'rose';

export const SUPPORTED_IMPORT_BLOCK_TYPES = [
  'heading',
  'paragraph',
  'callout',
  'quote',
  'bulletList',
  'orderedList',
  'table',
  'code',
  'image',
  'divider',
] as const;

export const ImportReferenceSchema = z.object({
  key: z
    .string({ error: 'مفتاح المصدر (key) مطلوب كنص مثل "ref-1"' })
    .trim()
    .min(1, 'مفتاح المصدر (key) لا يمكن أن يكون فارغًا')
    .max(60, 'مفتاح المصدر طويل جدًا'),
  title: z
    .string({ error: 'عنوان المصدر (title) مطلوب كنص' })
    .trim()
    .min(1, 'عنوان المصدر مطلوب')
    .max(250, 'عنوان المصدر طويل جدًا'),
  url: z
    .string({ error: 'رابط المصدر (url) يجب أن يكون نصًا' })
    .trim()
    .refine(
      (v) => v === '' || /^https?:\/\/.+/i.test(v),
      'الرابط لازم يبدأ بـ http:// أو https:// (أو يُترك فارغًا للكتب الأوفلاين)'
    )
    .optional()
    .default(''),
  type: z
    .enum(['article', 'paper', 'video', 'book', 'other'], {
      error:
        'نوع المصدر (type) يجب أن يكون article أو paper أو video أو book أو other',
    })
    .optional()
    .default('article'),
  summary: z
    .string()
    .trim()
    .max(1500, 'ملخص المصدر طويل جدًا (الحد الأقصى 1500 حرف)')
    .nullish()
    .transform((v) => v ?? ''),
});

const HeadingBlockSchema = z.object({
  type: z.literal('heading'),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)], {
    error: 'مستوى العنوان (level) يجب أن يكون 1 أو 2 أو 3',
  }),
  text: z
    .string({ error: 'نص العنوان (text) مطلوب' })
    .trim()
    .min(1, 'نص العنوان لا يمكن أن يكون فارغًا'),
});

const ParagraphBlockSchema = z.object({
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
  textColor: z
    .enum(['default', 'accent', 'muted', 'danger', 'success'], {
      error:
        'لون الخط (textColor) يجب أن يكون default أو accent أو muted أو danger أو success',
    })
    .nullish()
    .transform((v) => v ?? undefined),
  refKeys: z
    .array(z.string().trim().min(1))
    .max(20)
    .nullish()
    .transform((v) => v ?? undefined),
});

const CalloutBlockSchema = z.object({
  type: z.literal('callout'),
  variant: z
    .enum(['info', 'warning', 'takeaway', 'example'], {
      error:
        'نوع الصندوق (variant) يجب أن يكون info أو warning أو takeaway أو example',
    })
    .nullish()
    .transform((v) => v ?? 'info'),
  title: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => v || undefined),
  text: z
    .string({ error: 'محتوى الصندوق (text) مطلوب' })
    .trim()
    .min(1, 'محتوى الصندوق لا يمكن أن يكون فارغًا'),
});

const QuoteBlockSchema = z.object({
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
    .transform((v) => v || undefined),
});

const ImageBlockSchema = z.object({
  type: z.literal('image'),
  url: z
    .string({ error: 'رابط الصورة (url) مطلوب' })
    .trim()
    .refine(
      (v) => /^https?:\/\/.+/i.test(v),
      'رابط الصورة لازم يبدأ بـ http:// أو https://'
    ),
  alt: z
    .string()
    .trim()
    .max(250)
    .nullish()
    .transform((v) => v ?? ''),
  caption: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => v ?? ''),
});

const ListBlockSchema = z.object({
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

const TableBlockSchema = z.object({
  type: z.literal('table'),
  headers: z
    .array(
      z
        .union([z.string(), z.number(), z.boolean()])
        .transform((h) => String(h).trim()),
      {
        error: 'الجدول ناقصه مصفوفة الأعمدة (headers)',
      }
    )
    .min(1, 'مصفوفة الأعمدة (headers) لازم تحتوي على عمود واحد على الأقل'),
  rows: z
    .array(
      z.array(
        z
          .union([z.string(), z.number(), z.boolean(), z.null()])
          .transform((cell) => (cell === null ? '' : String(cell))),
        { error: 'كل صف في الجدول (rows) يجب أن يكون مصفوفة قيم' }
      ),
      { error: 'الجدول لازم يحتوي على مصفوفة الصفوف (rows)' }
    )
    .default([]),
});

const CodeBlockSchema = z.object({
  type: z.literal('code'),
  language: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => v || undefined),
  code: z
    .string({ error: 'محتوى الكود (code) مطلوب كنص' })
    .min(1, 'محتوى الكود لا يمكن أن يكون فارغًا'),
});

const DividerBlockSchema = z.object({
  type: z.literal('divider'),
});

export const ImportBlockSchema = z.discriminatedUnion(
  'type',
  [
    HeadingBlockSchema,
    ParagraphBlockSchema,
    CalloutBlockSchema,
    QuoteBlockSchema,
    ListBlockSchema,
    TableBlockSchema,
    CodeBlockSchema,
    ImageBlockSchema,
    DividerBlockSchema,
  ],
  {
    error: `نوع البلوك غير مدعوم — الأنواع المدعومة: ${SUPPORTED_IMPORT_BLOCK_TYPES.join(', ')}`,
  }
);

export const ImportAttachmentSchema = z.preprocess(
  (val) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      if (!obj.externalUrl && typeof obj.url === 'string') {
        return { ...obj, externalUrl: obj.url };
      }
    }
    return val;
  },
  z.object({
    kind: z
      .enum(['image_link', 'pdf_link', 'video_link'], {
        error:
          'نوع المرفق (kind) يجب أن يكون image_link أو pdf_link أو video_link',
      })
      .optional()
      .default('image_link'),
    title: z
      .string({ error: 'عنوان المرفق (title) مطلوب' })
      .trim()
      .min(1, 'عنوان المرفق لا يمكن أن يكون فارغًا')
      .max(250),
    externalUrl: z
      .string({
        error:
          'رابط المرفق (externalUrl) مطلوب ويجب أن يبدأ بـ http:// أو https://',
      })
      .trim()
      .refine(
        (v) => /^https?:\/\/.+/i.test(v),
        'رابط المرفق (externalUrl) لازم يبدأ بـ http:// أو https://'
      ),
    caption: z
      .string()
      .trim()
      .max(1500)
      .nullish()
      .transform((v) => v ?? ''),
  })
);

export const ImportNoteSchema = z.object({
  quote: z.string().trim().max(2000).optional().default(''),
  noteText: z
    .string({ error: 'نص الملاحظة (noteText) مطلوب' })
    .trim()
    .min(1, 'نص الملاحظة لا يمكن أن يكون فارغًا')
    .max(4000, 'نص الملاحظة طويل جدًا'),
  color: z
    .enum(['yellow', 'green', 'blue', 'rose'], {
      error:
        'لون الملاحظة (color) يجب أن يكون yellow أو green أو blue أو rose',
    })
    .nullish()
    .transform((v) => v ?? 'yellow'),
});

export const ImportRecallCardSchema = z.object({
  question: z
    .string({ error: 'سؤال بطاقة المراجعة (question) مطلوب' })
    .trim()
    .min(2, 'سؤال البطاقة يجب ألا يقل عن حرفين')
    .max(600, 'سؤال البطاقة طويل جدًا'),
  answer: z
    .string({ error: 'إجابة بطاقة المراجعة (answer) مطلوبة' })
    .trim()
    .min(1, 'إجابة البطاقة مطلوبة')
    .max(2000, 'إجابة البطاقة طويلة جدًا'),
});

export const ResearchImportSchema = z.object({
  title: z
    .string({ error: 'عنوان التقرير (title) مطلوب كنص' })
    .trim()
    .min(2, 'عنوان التقرير يجب أن لا يقل عن حرفين')
    .max(300, 'عنوان التقرير طويل جدًا'),
  summary: z
    .string()
    .trim()
    .max(1500, 'ملخص التقرير طويل جدًا (الحد الأقصى 1500 حرف)')
    .nullish()
    .transform((v) => v ?? ''),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(25, 'الحد الأقصى للوسوم هو 25 وسمًا')
    .nullish()
    .transform((v) => v ?? []),
  status: z
    .enum(['new', 'studying', 'completed'], {
      error: 'حالة التقرير (status) يجب أن تكون new أو studying أو completed',
    })
    .nullish()
    .transform((v) => v ?? 'new'),
  references: z
    .array(ImportReferenceSchema)
    .max(100, 'الحد الأقصى للمصادر هو 100 مصدر')
    .nullish()
    .transform((v) => v ?? []),
  attachments: z
    .array(ImportAttachmentSchema)
    .max(100, 'الحد الأقصى للمرفقات هو 100 مرفق')
    .nullish()
    .transform((v) => v ?? []),
  blocks: z
    .array(ImportBlockSchema, {
      error: 'يجب تضمين مصفوفة blocks تحتوي على فقرات وعناصر التقرير',
    })
    .min(1, 'يجب أن يحتوي حقل blocks على عنصر واحد على الأقل'),
  notes: z
    .array(ImportNoteSchema)
    .max(200)
    .nullish()
    .transform((v) => v ?? []),
  recallCards: z
    .array(ImportRecallCardSchema)
    .max(40, 'الحد الأقصى لبطاقات المراجعة هو 40 بطاقة')
    .nullish()
    .transform((v) => v ?? []),
  personalDecision: z
    .string()
    .trim()
    .max(5000)
    .nullish()
    .transform((v) => v ?? ''),
  structuredSummary: StructuredSummaryRecordSchema.optional(),
});

export type ResearchImport = z.infer<typeof ResearchImportSchema>;
export type ImportBlock = z.infer<typeof ImportBlockSchema>;
export type ImportReferenceInput = z.infer<typeof ImportReferenceSchema>;
export type ImportAttachmentInput = z.infer<typeof ImportAttachmentSchema>;
export type ImportNoteInput = z.infer<typeof ImportNoteSchema>;
export type ImportRecallCardInput = z.infer<typeof ImportRecallCardSchema>;

/**
 * Extracts the outermost balanced `{ ... }` JSON object cleanly while ignoring text inside string literals.
 */
export function extractOutermostJsonObject(input: string): string | null {
  const start = input.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return input.slice(start, i + 1);
      }
    }
  }

  // Fallback if response truncated trailing brace
  const lastBrace = input.lastIndexOf('}');
  if (lastBrace > start) {
    return input.slice(start, lastBrace + 1);
  }
  return null;
}

/**
 * Normalizes accidental Markdown fences and conversational wrapper text.
 */
export function cleanRawAiText(raw: string): {
  candidate: string;
  hadMarkdownFence: boolean;
  hadConversationalWrapper: boolean;
} {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  let cleaned = trimmed;
  let hadMarkdownFence = false;
  let hadConversationalWrapper = false;

  const fenceMatch = /```(?:json|JSON)?\s*\r?\n?([\s\S]*?)```/.exec(cleaned);
  if (fenceMatch && fenceMatch[1].trim().startsWith('{')) {
    hadMarkdownFence = true;
    cleaned = fenceMatch[1].trim();
  } else if (/^```(?:json|JSON)?/i.test(cleaned) || /```\s*$/.test(cleaned)) {
    hadMarkdownFence = true;
    cleaned = cleaned
      .replace(/^```(?:json|JSON)?\s*/i, '')
      .replace(/\s*```\s*$/, '')
      .trim();
  }

  const extracted = extractOutermostJsonObject(cleaned);
  if (extracted && extracted.length < cleaned.length) {
    hadConversationalWrapper = true;
    cleaned = extracted;
  }

  return {
    candidate: cleaned,
    hadMarkdownFence,
    hadConversationalWrapper,
  };
}

export function normalizeSmartQuotesAndCommas(jsonText: string): string {
  return jsonText
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,\s*([}\]])/g, '$1');
}

export function formatZodIssuePath(path: PropertyKey[]): string {
  if (path.length === 0) {
    return 'جذر البيانات';
  }

  const root = String(path[0]);
  if (
    (root === 'blocks' ||
      root === 'references' ||
      root === 'attachments' ||
      root === 'notes' ||
      root === 'tags') &&
    typeof path[1] === 'number'
  ) {
    const itemNum = path[1] + 1;
    const field = path.slice(2).map(String).join('.');
    const sectionAr =
      root === 'blocks'
        ? 'الفقرات/العناصر'
        : root === 'references'
        ? 'المصادر'
        : root === 'attachments'
        ? 'المرفقات'
        : root === 'notes'
        ? 'الملاحظات'
        : 'الوسوم';
    return field
      ? `${root}[${path[1]}].${field} (عنصر ${sectionAr} رقم ${itemNum})`
      : `${root}[${path[1]}] (عنصر ${sectionAr} رقم ${itemNum})`;
  }

  return path.map(String).join('.');
}

export function formatImportZodError(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) {
    return 'بنية الـ JSON غير مطابقة للمخطط المطلوب.';
  }

  const location = formatZodIssuePath(issue.path);
  let detail = issue.message;

  if (issue.code === 'invalid_union') {
    detail = `نوع البلوك أو بنيته غير صالحة — الأنواع المدعومة: ${SUPPORTED_IMPORT_BLOCK_TYPES.join(', ')}.`;
  }

  return `${location}: ${detail}`;
}

export type ParseImportResult =
  | { ok: true; data: ResearchImport }
  | { ok: false; error: string };

/**
 * Parses and validates raw AI/JSON text safely into a strongly-typed ResearchImport structure.
 */
export function parseAiJsonInput(raw: string): ParseImportResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'يرجى لصق كود JSON أولًا.' };
  }

  const { candidate } = cleanRawAiText(trimmed);
  let parsedJson: unknown;

  try {
    parsedJson = JSON.parse(candidate);
  } catch {
    try {
      const normalized = normalizeSmartQuotesAndCommas(candidate);
      parsedJson = JSON.parse(normalized);
    } catch (parseErr) {
      const msg =
        parseErr instanceof Error ? parseErr.message : 'صيغة JSON غير مكتملة';
      return {
        ok: false,
        error: `تعذر قراءة صيغة JSON: تأكد من صحة الأقواس وعلامات التنصيص (${msg}).`,
      };
    }
  }

  const validated = ResearchImportSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      ok: false,
      error: formatImportZodError(validated.error),
    };
  }

  return { ok: true, data: validated.data };
}
