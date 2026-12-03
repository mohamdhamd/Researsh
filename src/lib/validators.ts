import { z } from 'zod';

export const SignupSchema = z.object({
  name: z.string().trim().min(2, 'الاسم يجب أن لا يقل عن حرفين').max(80),
  email: z.string().trim().toLowerCase().email('صيغة البريد الإلكتروني غير صحيحة').max(160),
  password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل').max(128)
});

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('صيغة البريد الإلكتروني غير صحيحة'),
  password: z.string().min(1, 'كلمة المرور مطلوبة')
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
  kind: z.enum(['image', 'pdf', 'image_link', 'pdf_link', 'video_link']),
  title: z.string().trim().min(1, 'عنوان المرفق مطلوب').max(250),
  caption: z.string().trim().max(1500).optional().default(''),
  fileId: z.string().trim().max(80).optional(),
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

export const CreateReportSchema = z.object({
  clientId: z.string().uuid('معرف التقرير غير صالح').optional(),
  folderId: z.string().trim().max(80).nullable().optional().default(null),
  title: z.string().trim().min(2, 'عنوان التقرير مطلوب').max(300),
  summary: z.string().trim().max(1500).optional().default(''),
  tags: z.array(z.string().trim().min(1).max(40)).max(25).optional().default([]),
  status: z.enum(['new', 'studying', 'completed']).optional().default('new'),
  contentJson: z.unknown().optional().default(null),
  plainText: z.string().max(500000).optional().default(''),
  references: z.array(ReportReferenceSchema).max(100).optional().default([]),
  notes: z.array(ReportNoteSchema).max(200).optional().default([]),
  attachments: z.array(ReportAttachmentSchema).max(150).optional().default([])
});

export const UpdateReportSchema = z.object({
  folderId: z.string().trim().max(80).nullable().optional(),
  title: z.string().trim().min(2, 'عنوان التقرير مطلوب').max(300).optional(),
  summary: z.string().trim().max(1500).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
  status: z.enum(['new', 'studying', 'completed']).optional(),
  contentJson: z.unknown().optional(),
  plainText: z.string().max(500000).optional(),
  references: z.array(ReportReferenceSchema).max(100).optional(),
  notes: z.array(ReportNoteSchema).max(200).optional(),
  attachments: z.array(ReportAttachmentSchema).max(150).optional(),
  isDeleted: z.boolean().optional()
});
