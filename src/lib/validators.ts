import { z } from 'zod';

export const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;

export const SignupSchema = z.object({
  username: z
    .string({ error: 'اسم المستخدم مطلوب' })
    .trim()
    .toLowerCase()
    .regex(
      USERNAME_REGEX,
      'اسم المستخدم يجب أن يكون 3 إلى 24 حرفًا إنجليزيًا أو رقمًا أو (. _ -) بدون مسافات'
    ),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .nullish()
    .transform((v) => (!v ? undefined : v))
    .refine(
      (v) => v === undefined || z.string().email().safeParse(v).success,
      'صيغة البريد الإلكتروني غير صحيحة'
    ),
  name: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => v || ''),
  password: z
    .string()
    .min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل')
    .max(128),
});

export const LoginSchema = z
  .object({
    identifier: z.string().trim().toLowerCase().optional(),
    email: z.string().trim().toLowerCase().optional(),
    password: z.string().min(1, 'كلمة المرور مطلوبة'),
  })
  .transform((val) => ({
    identifier: (val.identifier || val.email || '').trim().toLowerCase(),
    password: val.password,
  }))
  .refine((val) => val.identifier.length > 0, {
    message: 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني',
    path: ['identifier'],
  });

export const UpdateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'الاسم المعروض يجب أن لا يقل عن حرفين')
    .max(80)
    .optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      USERNAME_REGEX,
      'اسم المستخدم يجب أن يكون 3 إلى 24 حرفًا إنجليزيًا أو رقمًا أو (. _ -) بدون مسافات'
    )
    .optional(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : !v ? null : v))
    .refine(
      (v) =>
        v === undefined ||
        v === null ||
        z.string().email().safeParse(v).success,
      'صيغة البريد الإلكتروني غير صحيحة'
    ),
});

export const CreateFolderSchema = z.object({
  clientId: z.string().uuid('معرف المجلد غير صالح').optional(),
  name: z.string().trim().min(1, 'اسم المجلد مطلوب').max(80, 'اسم المجلد طويل جدًا'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'صيغة اللون غير صالحة')
    .optional()
    .default('#0F766E')
});

export const UpdateFolderSchema = z.object({
  name: z.string().trim().min(1, 'اسم المجلد مطلوب').max(80).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'صيغة اللون غير صالحة')
    .optional(),
  isDeleted: z.boolean().optional()
});

export const ReportReferenceSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1, 'عنوان المرجع مطلوب').max(250),
  url: z
    .string()
    .trim()
    .refine((v) => v === '' || /^https?:\/\/.+/i.test(v), 'الرابط يجب أن يبدأ بـ http:// أو https://')
    .optional()
    .default(''),
  type: z.enum(['article', 'paper', 'video', 'book', 'other']).default('article'),
  summary: z.string().trim().max(1000).optional().default(''),
  createdAt: z.string().optional()
});

export const ReportNoteSchema = z.object({
  id: z.string().trim().min(1).max(80),
  quote: z.string().trim().max(2000).optional().default(''),
  noteText: z.string().trim().min(1, 'نص الملاحظة مطلوب').max(4000),
  color: z.string().trim().max(40).optional().default('#FEF3C7'),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional()
});

export const ReportAttachmentSchema = z.object({
  id: z.string().trim().min(1).max(80),
  kind: z.enum([
    'image',
    'pdf',
    'audio',
    'image_link',
    'pdf_link',
    'video_link',
  ]),
  title: z.string().trim().min(1, 'عنوان المرفق مطلوب').max(250),
  caption: z.string().trim().max(1500).optional().default(''),
  fileId: z.string().trim().max(80).optional(),
  r2Key: z.string().trim().max(500).optional(),
  externalUrl: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^https?:\/\/.+/i.test(v),
      'الرابط يجب أن يبدأ بـ http:// أو https://'
    )
    .optional(),
  mimeType: z.string().trim().max(120).optional(),
  sizeBytes: z.number().nonnegative().optional(),
  createdAt: z.string().optional()
});

export const RecallCardSchema = z.object({
  id: z.string().trim().min(1).max(80),
  question: z.string().trim().min(1, 'السؤال مطلوب').max(600),
  answer: z.string().trim().min(1, 'الإجابة مطلوبة').max(2000),
  confidence: z.enum(['hard', 'good', 'easy']).optional(),
  lastReviewedAt: z.string().nullable().optional(),
});

export const StructuredSummaryRecordSchema = z
  .object({
    tldr: z.string().trim().min(1, 'ملخص الزتونة مطلوب').max(3000),
    keyPoints: z.array(z.string().trim().min(1).max(1000)).max(30).default([]),
    keyTerms: z
      .array(
        z.object({
          term: z.string().trim().min(1).max(300),
          meaning: z.string().trim().min(1).max(1000),
        })
      )
      .max(40)
      .optional()
      .default([]),
    actionableTakeaway: z.string().trim().max(2000).optional().default(''),
    style: z.enum(['brief', 'balanced', 'detailed']).optional(),
    updatedAt: z.string().optional(),
  })
  .nullable();

export const CreateReportSchema = z.object({
  clientId: z.string().uuid('معرف التقرير غير صالح').optional(),
  folderId: z.string().trim().max(80).nullable().optional().default(null),
  title: z.string().trim().min(2, 'عنوان التقرير مطلوب').max(300),
  summary: z.string().trim().max(3000).optional().default(''),
  structuredSummary: StructuredSummaryRecordSchema.optional().default(null),
  tags: z.array(z.string().trim().min(1).max(40)).max(25).optional().default([]),
  status: z.enum(['new', 'studying', 'completed']).optional().default('new'),
  contentJson: z.unknown().optional().default(null),
  plainText: z.string().max(500000).optional().default(''),
  references: z.array(ReportReferenceSchema).max(100).optional().default([]),
  notes: z.array(ReportNoteSchema).max(200).optional().default([]),
  attachments: z.array(ReportAttachmentSchema).max(150).optional().default([]),
  recallCards: z.array(RecallCardSchema).max(60).optional().default([]),
  lastReviewedAt: z.string().nullable().optional().default(null),
  personalDecision: z.string().trim().max(5000).optional().default(''),
  relatedReportIds: z.array(z.string().trim().min(1).max(120)).max(50).optional().default([]),
});

export const UpdateReportSchema = z.object({
  folderId: z.string().trim().max(80).nullable().optional(),
  title: z.string().trim().min(2, 'عنوان التقرير مطلوب').max(300).optional(),
  summary: z.string().trim().max(3000).optional(),
  structuredSummary: StructuredSummaryRecordSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
  status: z.enum(['new', 'studying', 'completed']).optional(),
  contentJson: z.unknown().optional(),
  plainText: z.string().max(500000).optional(),
  references: z.array(ReportReferenceSchema).max(100).optional(),
  notes: z.array(ReportNoteSchema).max(200).optional(),
  attachments: z.array(ReportAttachmentSchema).max(150).optional(),
  recallCards: z.array(RecallCardSchema).max(60).optional(),
  lastReviewedAt: z.string().nullable().optional(),
  personalDecision: z.string().trim().max(5000).optional(),
  relatedReportIds: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  isDeleted: z.boolean().optional(),
});

export const CreateInboxItemSchema = z
  .object({
    clientId: z.string().uuid('معرف الالتقاط غير صالح').optional(),
    kind: z.enum(['thought', 'link', 'image']).optional().default('thought'),
    content: z.string().trim().max(20000).optional().default(''),
    url: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^https?:\/\/.+/i.test(v),
        'الرابط يجب أن يبدأ بـ http:// أو https://'
      )
      .optional()
      .default(''),
    attachmentId: z.string().trim().max(120).nullable().optional().default(null),
    inlineThumbnail: z.string().max(300000).optional().default(''),
    status: z.enum(['open', 'converted', 'archived']).optional().default('open'),
    convertedReportClientId: z.string().trim().max(120).nullable().optional().default(null),
  })
  .refine(
    (data) =>
      Boolean(
        data.content.trim() ||
          data.url.trim() ||
          data.attachmentId ||
          data.inlineThumbnail
      ),
    'اكتب فكرة أو أضف رابطًا أو صورة للحفظ في الوارد'
  );

export const UpdateInboxItemSchema = z.object({
  kind: z.enum(['thought', 'link', 'image']).optional(),
  content: z.string().trim().max(20000).optional(),
  url: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^https?:\/\/.+/i.test(v),
      'الرابط يجب أن يبدأ بـ http:// أو https://'
    )
    .optional(),
  attachmentId: z.string().trim().max(120).nullable().optional(),
  inlineThumbnail: z.string().max(300000).optional(),
  status: z.enum(['open', 'converted', 'archived']).optional(),
  convertedReportClientId: z.string().trim().max(120).nullable().optional(),
  isDeleted: z.boolean().optional(),
});
