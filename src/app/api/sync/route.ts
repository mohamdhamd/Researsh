import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import {
  extractFormulasFromTipTapDoc,
  extractPlainTextFromLessonDoc,
} from '@/lib/courses/extract-formulas';
import {
  serializeCourse,
  serializeCourseUnit,
  serializeFolder,
  serializeInboxItem,
  serializeLesson,
  serializeReport,
  serializeStudySection,
  serializeStudyTopic,
} from '@/lib/serializers';
import {
  ExtractedFormulaSchema,
  LESSON_STUDY_STATUS_VALUES,
  LessonQuizItemSchema,
  RecallCardSchema,
  ReportAttachmentSchema,
  ReportNoteSchema,
  ReportReferenceSchema,
  StructuredSummaryRecordSchema,
  STUDY_SECTION_STATUS_VALUES,
  StudyCheckQuestionSchema,
  TeachingPrepSchema,
} from '@/lib/validators';
import { CourseModel } from '@/models/Course';
import { CourseUnitModel } from '@/models/CourseUnit';
import { FolderModel } from '@/models/Folder';
import { InboxItemModel } from '@/models/InboxItem';
import { LessonModel } from '@/models/Lesson';
import { ReportModel } from '@/models/Report';
import { StudySectionModel } from '@/models/StudySection';
import { StudyTopicModel } from '@/models/StudyTopic';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const SyncFolderChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  updatedAt: z.string().optional(),
  payload: z.object({
    name: z.string().trim().max(80).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncReportChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  baseUpdatedAt: z.string().nullable().optional(),
  updatedAt: z.string().optional(),
  payload: z.object({
    folderId: z.string().trim().max(120).nullable().optional(),
    title: z.string().trim().max(300).optional(),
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
    isArchived: z.boolean().optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncInboxChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  updatedAt: z.string().optional(),
  payload: z.object({
    kind: z.enum(['thought', 'link', 'image']).optional(),
    content: z.string().trim().max(20000).optional(),
    url: z
      .string()
      .trim()
      .refine((v) => v === '' || /^https?:\/\/.+/i.test(v))
      .optional(),
    attachmentId: z.string().trim().max(120).nullable().optional(),
    inlineThumbnail: z.string().max(300000).optional(),
    status: z.enum(['open', 'converted', 'archived']).optional(),
    convertedReportClientId: z.string().trim().max(120).nullable().optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncCourseChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  updatedAt: z.string().optional(),
  payload: z.object({
    title: z.string().trim().max(240).optional(),
    description: z.string().trim().max(2000).optional(),
    category: z.string().trim().max(80).optional(),
    level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    accentColor: z.string().trim().max(20).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
    youtubeTarget: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncCourseUnitChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  updatedAt: z.string().optional(),
  payload: z.object({
    courseClientId: z.string().trim().max(120).optional(),
    title: z.string().trim().max(240).optional(),
    description: z.string().trim().max(1500).optional(),
    orderIndex: z.number().int().min(0).max(5000).optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncLessonChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  baseUpdatedAt: z.string().nullable().optional(),
  updatedAt: z.string().optional(),
  payload: z.object({
    courseClientId: z.string().trim().max(120).optional(),
    unitClientId: z.string().trim().max(120).optional(),
    title: z.string().trim().max(260).optional(),
    summary: z.string().trim().max(2000).optional(),
    orderIndex: z.number().int().min(0).max(5000).optional(),
    studyStatus: z.enum(LESSON_STUDY_STATUS_VALUES).optional(),
    contentJson: z.unknown().optional(),
    plainText: z.string().max(500000).optional(),
    extractedFormulas: z.array(ExtractedFormulaSchema).max(150).optional(),
    quiz: z.array(LessonQuizItemSchema).max(50).optional(),
    teachingPrep: TeachingPrepSchema.optional(),
    references: z.array(ReportReferenceSchema).max(100).optional(),
    notes: z.array(ReportNoteSchema).max(200).optional(),
    linkedReportClientIds: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncStudyTopicChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  updatedAt: z.string().optional(),
  payload: z.object({
    title: z.string().trim().max(240).optional(),
    description: z.string().trim().max(2000).optional(),
    category: z.string().trim().max(80).optional(),
    accentColor: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
    sourceAi: z.string().trim().max(60).optional(),
    isArchived: z.boolean().optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncStudySectionChangeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  operation: z.enum(['upsert', 'delete']),
  updatedAt: z.string().optional(),
  payload: z.object({
    topicClientId: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().max(260).optional(),
    tldr: z.string().trim().max(2000).optional(),
    orderIndex: z.number().int().min(0).max(5000).optional(),
    status: z.enum(STUDY_SECTION_STATUS_VALUES).optional(),
    contentJson: z.unknown().optional(),
    plainText: z.string().max(500000).optional(),
    keyTakeaways: z.array(z.string().trim().min(1).max(500)).max(30).optional(),
    quickCheck: z.array(StudyCheckQuestionSchema).max(30).optional(),
    notes: z.array(ReportNoteSchema).max(200).optional(),
    references: z.array(ReportReferenceSchema).max(100).optional(),
    isDeleted: z.boolean().optional(),
  }),
});

const SyncRequestSchema = z.object({
  lastSyncedAt: z.string().nullable().optional().default(null),
  forceFullPull: z.boolean().optional().default(false),
  changes: z
    .object({
      folders: z.array(SyncFolderChangeSchema).max(200).optional().default([]),
      reports: z.array(SyncReportChangeSchema).max(200).optional().default([]),
      inboxItems: z.array(SyncInboxChangeSchema).max(300).optional().default([]),
      courses: z.array(SyncCourseChangeSchema).max(200).optional().default([]),
      courseUnits: z
        .array(SyncCourseUnitChangeSchema)
        .max(400)
        .optional()
        .default([]),
      lessons: z.array(SyncLessonChangeSchema).max(500).optional().default([]),
      studyTopics: z
        .array(SyncStudyTopicChangeSchema)
        .max(300)
        .optional()
        .default([]),
      studySections: z
        .array(SyncStudySectionChangeSchema)
        .max(600)
        .optional()
        .default([]),
    })
    .optional()
    .default({
      folders: [],
      reports: [],
      inboxItems: [],
      courses: [],
      courseUnits: [],
      lessons: [],
      studyTopics: [],
      studySections: [],
    }),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const parsed = await parseValidatedBody(request, SyncRequestSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { lastSyncedAt, forceFullPull, changes } = parsed.data;
    const conflicts: Array<{
      originalClientId: string;
      conflictCopyClientId: string;
      title: string;
    }> = [];
    const touchedFolderIds = new Set<string>();
    const touchedReportIds = new Set<string>();
    const touchedInboxIds = new Set<string>();
    const touchedCourseIds = new Set<string>();
    const touchedUnitIds = new Set<string>();
    const touchedLessonIds = new Set<string>();
    const touchedStudyTopicIds = new Set<string>();
    const touchedStudySectionIds = new Set<string>();

    // 1. Process pushed folder changes
    for (const fChange of changes.folders) {
      touchedFolderIds.add(fChange.clientId);
      if (fChange.operation === 'delete') {
        const deletedFolder = await FolderModel.findOneAndUpdate(
          { userId: auth.userObjectId, clientId: fChange.clientId },
          { $set: { isDeleted: true } },
          { new: true }
        ).lean();

        if (deletedFolder) {
          await ReportModel.updateMany(
            {
              userId: auth.userObjectId,
              folderId: {
                $in: [String(deletedFolder._id), deletedFolder.clientId],
              },
              isDeleted: false,
            },
            { $set: { folderId: null }, $inc: { version: 1 } }
          );
        }
        continue;
      }

      const folderName = fChange.payload.name || 'مجلد بدون اسم';
      const folderColor = fChange.payload.color || '#0F766E';

      await FolderModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: fChange.clientId },
        {
          $set: {
            name: folderName,
            color: folderColor,
            isDeleted: false,
          },
          $setOnInsert: {
            clientId: fChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 2. Process pushed report changes with non-destructive conflict protection
    for (const rChange of changes.reports) {
      touchedReportIds.add(rChange.clientId);
      const existing = await ReportModel.findOne({
        userId: auth.userObjectId,
        clientId: rChange.clientId,
      }).lean();

      const baseMs = rChange.baseUpdatedAt
        ? new Date(rChange.baseUpdatedAt).getTime()
        : NaN;
      const serverUpdatedMs = existing?.updatedAt
        ? new Date(existing.updatedAt).getTime()
        : 0;

      const hasConflict =
        Boolean(existing) &&
        !Number.isNaN(baseMs) &&
        serverUpdatedMs > baseMs;

      if (hasConflict && existing) {
        if (rChange.operation === 'upsert') {
          const baseTitle = rChange.payload.title || existing.title || 'تقرير';
          const conflictTitle = baseTitle.startsWith('[نسخة متعارضة]')
            ? baseTitle
            : `[نسخة متعارضة] ${baseTitle}`;
          const conflictClientId = crypto.randomUUID();
          const now = new Date();

          await ReportModel.create({
            clientId: conflictClientId,
            userId: auth.userObjectId,
            folderId:
              rChange.payload.folderId !== undefined
                ? rChange.payload.folderId
                : existing.folderId ?? null,
            title: conflictTitle,
            summary:
              rChange.payload.summary ??
              rChange.payload.structuredSummary?.tldr ??
              existing.summary ??
              '',
            structuredSummary:
              rChange.payload.structuredSummary !== undefined
                ? rChange.payload.structuredSummary
                  ? {
                      ...rChange.payload.structuredSummary,
                      updatedAt: rChange.payload.structuredSummary.updatedAt
                        ? new Date(rChange.payload.structuredSummary.updatedAt)
                        : now,
                    }
                  : null
                : existing.structuredSummary ?? null,
            tags: rChange.payload.tags ?? existing.tags ?? [],
            status: rChange.payload.status ?? existing.status ?? 'new',
            contentJson:
              rChange.payload.contentJson !== undefined
                ? rChange.payload.contentJson
                : existing.contentJson ?? null,
            plainText: rChange.payload.plainText ?? existing.plainText ?? '',
            references: (rChange.payload.references ?? existing.references ?? []).map(
              (ref) => ({
                ...ref,
                createdAt: ref.createdAt ? new Date(ref.createdAt) : now,
              })
            ),
            notes: (rChange.payload.notes ?? existing.notes ?? []).map((note) => ({
              ...note,
              createdAt: note.createdAt ? new Date(note.createdAt) : now,
              updatedAt: note.updatedAt ? new Date(note.updatedAt) : now,
            })),
            attachments: (
              rChange.payload.attachments ??
              existing.attachments ??
              []
            ).map((att) => ({
              ...att,
              createdAt: att.createdAt ? new Date(att.createdAt) : now,
            })),
            recallCards: (
              rChange.payload.recallCards ??
              existing.recallCards ??
              []
            ).map((card) => ({
              ...card,
              lastReviewedAt: card.lastReviewedAt
                ? new Date(card.lastReviewedAt)
                : null,
            })),
            lastReviewedAt:
              rChange.payload.lastReviewedAt !== undefined
                ? rChange.payload.lastReviewedAt
                  ? new Date(rChange.payload.lastReviewedAt)
                  : null
                : existing.lastReviewedAt ?? null,
            personalDecision:
              rChange.payload.personalDecision ?? existing.personalDecision ?? '',
            relatedReportIds:
              rChange.payload.relatedReportIds ?? existing.relatedReportIds ?? [],
            ...(typeof rChange.payload.isArchived === 'boolean'
              ? { isArchived: rChange.payload.isArchived }
              : typeof existing.isArchived === 'boolean'
              ? { isArchived: existing.isArchived }
              : {}),
            version: 1,
            isDeleted: false,
          });

          touchedReportIds.add(conflictClientId);
          conflicts.push({
            originalClientId: rChange.clientId,
            conflictCopyClientId: conflictClientId,
            title: conflictTitle,
          });
        }
        // Leave newer server record untouched so user keeps both versions cleanly
        continue;
      }

      if (rChange.operation === 'delete') {
        if (existing) {
          await ReportModel.findOneAndUpdate(
            { userId: auth.userObjectId, clientId: rChange.clientId },
            { $set: { isDeleted: true }, $inc: { version: 1 } }
          );
        }
        continue;
      }

      const now = new Date();
      const setFields: Record<string, unknown> = {
        folderId: rChange.payload.folderId ?? null,
        title: rChange.payload.title || existing?.title || 'تقرير بدون عنوان',
        summary:
          rChange.payload.summary ??
          rChange.payload.structuredSummary?.tldr ??
          existing?.summary ??
          '',
        tags: Array.from(
          new Set(
            (rChange.payload.tags ?? existing?.tags ?? [])
              .map((t) => t.trim())
              .filter(Boolean)
          )
        ),
        status: rChange.payload.status ?? existing?.status ?? 'new',
        contentJson:
          rChange.payload.contentJson !== undefined
            ? rChange.payload.contentJson
            : existing?.contentJson ?? null,
        plainText: rChange.payload.plainText ?? existing?.plainText ?? '',
        isDeleted: false,
      };

      if (rChange.payload.references !== undefined) {
        setFields.references = rChange.payload.references.map((ref) => ({
          ...ref,
          createdAt: ref.createdAt ? new Date(ref.createdAt) : now,
        }));
      }

      if (rChange.payload.notes !== undefined) {
        setFields.notes = rChange.payload.notes.map((note) => ({
          ...note,
          createdAt: note.createdAt ? new Date(note.createdAt) : now,
          updatedAt: note.updatedAt ? new Date(note.updatedAt) : now,
        }));
      }

      if (rChange.payload.attachments !== undefined) {
        setFields.attachments = rChange.payload.attachments.map((att) => ({
          ...att,
          createdAt: att.createdAt ? new Date(att.createdAt) : now,
        }));
      }

      if (rChange.payload.structuredSummary !== undefined) {
        setFields.structuredSummary = rChange.payload.structuredSummary
          ? {
              ...rChange.payload.structuredSummary,
              updatedAt: rChange.payload.structuredSummary.updatedAt
                ? new Date(rChange.payload.structuredSummary.updatedAt)
                : now,
            }
          : null;
      }

      if (rChange.payload.recallCards !== undefined) {
        setFields.recallCards = rChange.payload.recallCards.map((card) => ({
          ...card,
          lastReviewedAt: card.lastReviewedAt
            ? new Date(card.lastReviewedAt)
            : null,
        }));
      }

      if (rChange.payload.lastReviewedAt !== undefined) {
        setFields.lastReviewedAt = rChange.payload.lastReviewedAt
          ? new Date(rChange.payload.lastReviewedAt)
          : null;
      }

      if (rChange.payload.personalDecision !== undefined) {
        setFields.personalDecision = rChange.payload.personalDecision;
      }

      if (rChange.payload.relatedReportIds !== undefined) {
        setFields.relatedReportIds = Array.from(
          new Set(
            rChange.payload.relatedReportIds
              .map((rid) => rid.trim())
              .filter(Boolean)
          )
        );
      }

      if (rChange.payload.isArchived !== undefined) {
        setFields.isArchived = rChange.payload.isArchived;
      }

      await ReportModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: rChange.clientId },
        {
          $set: setFields,
          $inc: { version: 1 },
          $setOnInsert: {
            clientId: rChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 2b. Process pushed quick inbox items
    for (const iChange of changes.inboxItems) {
      touchedInboxIds.add(iChange.clientId);
      if (iChange.operation === 'delete') {
        await InboxItemModel.findOneAndUpdate(
          { userId: auth.userObjectId, clientId: iChange.clientId },
          { $set: { isDeleted: true } }
        );
        continue;
      }

      const inboxSetFields: Record<string, unknown> = {
        isDeleted: iChange.payload.isDeleted ?? false,
      };
      if (iChange.payload.kind !== undefined) {
        inboxSetFields.kind = iChange.payload.kind;
      }
      if (iChange.payload.content !== undefined) {
        inboxSetFields.content = iChange.payload.content;
      }
      if (iChange.payload.url !== undefined) {
        inboxSetFields.url = iChange.payload.url;
      }
      if (iChange.payload.attachmentId !== undefined) {
        inboxSetFields.attachmentId = iChange.payload.attachmentId;
      }
      if (iChange.payload.inlineThumbnail !== undefined) {
        inboxSetFields.inlineThumbnail = iChange.payload.inlineThumbnail;
      }
      if (iChange.payload.status !== undefined) {
        inboxSetFields.status = iChange.payload.status;
      }
      if (iChange.payload.convertedReportClientId !== undefined) {
        inboxSetFields.convertedReportClientId =
          iChange.payload.convertedReportClientId;
      }

      await InboxItemModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: iChange.clientId },
        {
          $set: inboxSetFields,
          $setOnInsert: {
            clientId: iChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 2c. Process pushed courses
    for (const cChange of changes.courses) {
      touchedCourseIds.add(cChange.clientId);
      if (cChange.operation === 'delete') {
        await CourseModel.findOneAndUpdate(
          { userId: auth.userObjectId, clientId: cChange.clientId },
          { $set: { isDeleted: true } }
        );
        await Promise.all([
          CourseUnitModel.updateMany(
            { userId: auth.userObjectId, courseClientId: cChange.clientId },
            { $set: { isDeleted: true } }
          ),
          LessonModel.updateMany(
            { userId: auth.userObjectId, courseClientId: cChange.clientId },
            { $set: { isDeleted: true }, $inc: { version: 1 } }
          ),
        ]);
        continue;
      }

      const courseSet: Record<string, unknown> = {
        isDeleted: cChange.payload.isDeleted ?? false,
      };
      if (cChange.payload.title !== undefined) courseSet.title = cChange.payload.title;
      if (cChange.payload.description !== undefined) {
        courseSet.description = cChange.payload.description;
      }
      if (cChange.payload.category !== undefined) {
        courseSet.category = cChange.payload.category;
      }
      if (cChange.payload.level !== undefined) courseSet.level = cChange.payload.level;
      if (cChange.payload.accentColor !== undefined) {
        courseSet.accentColor = cChange.payload.accentColor;
      }
      if (cChange.payload.tags !== undefined) {
        courseSet.tags = Array.from(
          new Set(cChange.payload.tags.map((t) => t.trim()).filter(Boolean))
        );
      }
      if (cChange.payload.youtubeTarget !== undefined) {
        courseSet.youtubeTarget = cChange.payload.youtubeTarget;
      }
      if (cChange.payload.isArchived !== undefined) {
        courseSet.isArchived = cChange.payload.isArchived;
      }

      await CourseModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: cChange.clientId },
        {
          $set: courseSet,
          $setOnInsert: {
            clientId: cChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 2d. Process pushed course units
    for (const uChange of changes.courseUnits) {
      touchedUnitIds.add(uChange.clientId);
      if (uChange.operation === 'delete') {
        await CourseUnitModel.findOneAndUpdate(
          { userId: auth.userObjectId, clientId: uChange.clientId },
          { $set: { isDeleted: true } }
        );
        await LessonModel.updateMany(
          { userId: auth.userObjectId, unitClientId: uChange.clientId },
          { $set: { isDeleted: true }, $inc: { version: 1 } }
        );
        continue;
      }

      const unitSet: Record<string, unknown> = {
        isDeleted: uChange.payload.isDeleted ?? false,
      };
      if (uChange.payload.courseClientId !== undefined) {
        unitSet.courseClientId = uChange.payload.courseClientId;
      }
      if (uChange.payload.title !== undefined) unitSet.title = uChange.payload.title;
      if (uChange.payload.description !== undefined) {
        unitSet.description = uChange.payload.description;
      }
      if (uChange.payload.orderIndex !== undefined) {
        unitSet.orderIndex = uChange.payload.orderIndex;
      }

      await CourseUnitModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: uChange.clientId },
        {
          $set: unitSet,
          $setOnInsert: {
            clientId: uChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 2e. Process pushed lessons cleanly
    for (const lChange of changes.lessons) {
      touchedLessonIds.add(lChange.clientId);
      if (lChange.operation === 'delete') {
        await LessonModel.findOneAndUpdate(
          { userId: auth.userObjectId, clientId: lChange.clientId },
          { $set: { isDeleted: true }, $inc: { version: 1 } }
        );
        continue;
      }

      const now = new Date();
      const lessonSet: Record<string, unknown> = {
        isDeleted: lChange.payload.isDeleted ?? false,
      };
      if (lChange.payload.courseClientId !== undefined) {
        lessonSet.courseClientId = lChange.payload.courseClientId;
      }
      if (lChange.payload.unitClientId !== undefined) {
        lessonSet.unitClientId = lChange.payload.unitClientId;
      }
      if (lChange.payload.title !== undefined) lessonSet.title = lChange.payload.title;
      if (lChange.payload.summary !== undefined) {
        lessonSet.summary = lChange.payload.summary;
      }
      if (lChange.payload.orderIndex !== undefined) {
        lessonSet.orderIndex = lChange.payload.orderIndex;
      }
      if (lChange.payload.studyStatus !== undefined) {
        lessonSet.studyStatus = lChange.payload.studyStatus;
      }
      if (lChange.payload.contentJson !== undefined) {
        lessonSet.contentJson = lChange.payload.contentJson;
        if (lChange.payload.extractedFormulas === undefined) {
          lessonSet.extractedFormulas = extractFormulasFromTipTapDoc(
            lChange.payload.contentJson
          );
        }
        if (lChange.payload.plainText === undefined) {
          lessonSet.plainText = extractPlainTextFromLessonDoc(
            lChange.payload.contentJson
          );
        }
      }
      if (lChange.payload.plainText !== undefined) {
        lessonSet.plainText = lChange.payload.plainText;
      }
      if (lChange.payload.extractedFormulas !== undefined) {
        lessonSet.extractedFormulas = lChange.payload.extractedFormulas;
      }
      if (lChange.payload.quiz !== undefined) lessonSet.quiz = lChange.payload.quiz;
      if (lChange.payload.teachingPrep !== undefined) {
        lessonSet.teachingPrep = lChange.payload.teachingPrep;
      }
      if (lChange.payload.references !== undefined) {
        lessonSet.references = lChange.payload.references.map((ref) => ({
          ...ref,
          createdAt: ref.createdAt ? new Date(ref.createdAt) : now,
        }));
      }
      if (lChange.payload.notes !== undefined) {
        lessonSet.notes = lChange.payload.notes.map((note) => ({
          ...note,
          createdAt: note.createdAt ? new Date(note.createdAt) : now,
          updatedAt: note.updatedAt ? new Date(note.updatedAt) : now,
        }));
      }
      if (lChange.payload.linkedReportClientIds !== undefined) {
        lessonSet.linkedReportClientIds = lChange.payload.linkedReportClientIds;
      }

      await LessonModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: lChange.clientId },
        {
          $set: lessonSet,
          $inc: { version: 1 },
          $setOnInsert: {
            clientId: lChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 2f. Process pushed study topics
    for (const tChange of changes.studyTopics) {
      touchedStudyTopicIds.add(tChange.clientId);
      if (tChange.operation === 'delete') {
        await StudyTopicModel.findOneAndUpdate(
          { userId: auth.userObjectId, clientId: tChange.clientId },
          { $set: { isDeleted: true } }
        );
        await StudySectionModel.updateMany(
          { userId: auth.userObjectId, topicClientId: tChange.clientId },
          { $set: { isDeleted: true }, $inc: { version: 1 } }
        );
        continue;
      }

      const topicSet: Record<string, unknown> = {
        isDeleted: tChange.payload.isDeleted ?? false,
      };
      if (tChange.payload.title !== undefined) topicSet.title = tChange.payload.title;
      if (tChange.payload.description !== undefined) {
        topicSet.description = tChange.payload.description;
      }
      if (tChange.payload.category !== undefined) {
        topicSet.category = tChange.payload.category;
      }
      if (tChange.payload.accentColor !== undefined) {
        topicSet.accentColor = tChange.payload.accentColor;
      }
      if (tChange.payload.tags !== undefined) {
        topicSet.tags = Array.from(
          new Set(tChange.payload.tags.map((t) => t.trim()).filter(Boolean))
        );
      }
      if (tChange.payload.sourceAi !== undefined) {
        topicSet.sourceAi = tChange.payload.sourceAi;
      }
      if (tChange.payload.isArchived !== undefined) {
        topicSet.isArchived = tChange.payload.isArchived;
      }

      await StudyTopicModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: tChange.clientId },
        {
          $set: topicSet,
          $setOnInsert: {
            clientId: tChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 2g. Process pushed study sections
    for (const sChange of changes.studySections) {
      touchedStudySectionIds.add(sChange.clientId);
      if (sChange.operation === 'delete') {
        await StudySectionModel.findOneAndUpdate(
          { userId: auth.userObjectId, clientId: sChange.clientId },
          { $set: { isDeleted: true }, $inc: { version: 1 } }
        );
        continue;
      }

      const now = new Date();
      const secSet: Record<string, unknown> = {
        isDeleted: sChange.payload.isDeleted ?? false,
      };
      if (sChange.payload.topicClientId !== undefined) {
        secSet.topicClientId = sChange.payload.topicClientId;
      }
      if (sChange.payload.title !== undefined) secSet.title = sChange.payload.title;
      if (sChange.payload.tldr !== undefined) secSet.tldr = sChange.payload.tldr;
      if (sChange.payload.orderIndex !== undefined) {
        secSet.orderIndex = sChange.payload.orderIndex;
      }
      if (sChange.payload.status !== undefined) secSet.status = sChange.payload.status;
      if (sChange.payload.contentJson !== undefined) {
        secSet.contentJson = sChange.payload.contentJson;
        if (sChange.payload.plainText === undefined) {
          secSet.plainText = extractPlainTextFromLessonDoc(
            sChange.payload.contentJson
          );
        }
      }
      if (sChange.payload.plainText !== undefined) {
        secSet.plainText = sChange.payload.plainText;
      }
      if (sChange.payload.keyTakeaways !== undefined) {
        secSet.keyTakeaways = sChange.payload.keyTakeaways;
      }
      if (sChange.payload.quickCheck !== undefined) {
        secSet.quickCheck = sChange.payload.quickCheck;
      }
      if (sChange.payload.notes !== undefined) {
        secSet.notes = sChange.payload.notes.map((n) => ({
          ...n,
          createdAt: n.createdAt ? new Date(n.createdAt) : now,
          updatedAt: n.updatedAt ? new Date(n.updatedAt) : now,
        }));
      }
      if (sChange.payload.references !== undefined) {
        secSet.references = sChange.payload.references.map((r) => ({
          ...r,
          createdAt: r.createdAt ? new Date(r.createdAt) : now,
        }));
      }

      await StudySectionModel.findOneAndUpdate(
        { userId: auth.userObjectId, clientId: sChange.clientId },
        {
          $set: secSet,
          $inc: { version: 1 },
          $setOnInsert: {
            clientId: sChange.clientId,
            userId: auth.userObjectId,
          },
        },
        { upsert: true, new: true }
      );
    }

    // 3. Pull deltas cleanly (capture serverTime cleanly)
    const serverTime = new Date().toISOString();
    const sinceDate =
      !forceFullPull && lastSyncedAt ? new Date(lastSyncedAt) : null;
    const validSince =
      sinceDate && !Number.isNaN(sinceDate.getTime()) ? sinceDate : null;

    const folderFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };
    const reportFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };
    const inboxFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };
    const courseFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };
    const unitFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };
    const lessonFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };
    const studyTopicFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };
    const studySectionFilter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };

    if (validSince) {
      folderFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedFolderIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedFolderIds) } }]
          : []),
      ];
      reportFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedReportIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedReportIds) } }]
          : []),
      ];
      inboxFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedInboxIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedInboxIds) } }]
          : []),
      ];
      courseFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedCourseIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedCourseIds) } }]
          : []),
      ];
      unitFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedUnitIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedUnitIds) } }]
          : []),
      ];
      lessonFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedLessonIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedLessonIds) } }]
          : []),
      ];
      studyTopicFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedStudyTopicIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedStudyTopicIds) } }]
          : []),
      ];
      studySectionFilter.$or = [
        { updatedAt: { $gt: validSince } },
        ...(touchedStudySectionIds.size > 0
          ? [{ clientId: { $in: Array.from(touchedStudySectionIds) } }]
          : []),
      ];
    } else {
      folderFilter.isDeleted = false;
      reportFilter.isDeleted = false;
      inboxFilter.isDeleted = false;
      courseFilter.isDeleted = false;
      unitFilter.isDeleted = false;
      lessonFilter.isDeleted = false;
      studyTopicFilter.isDeleted = false;
      studySectionFilter.isDeleted = false;
    }

    const [
      pulledFolders,
      pulledReports,
      pulledInboxItems,
      pulledCourses,
      pulledCourseUnits,
      pulledLessons,
      pulledStudyTopics,
      pulledStudySections,
    ] = await Promise.all([
      FolderModel.find(folderFilter).sort({ createdAt: 1 }).lean(),
      ReportModel.find(reportFilter).sort({ updatedAt: -1 }).lean(),
      InboxItemModel.find(inboxFilter).sort({ updatedAt: -1 }).lean(),
      CourseModel.find(courseFilter).sort({ updatedAt: -1 }).lean(),
      CourseUnitModel.find(unitFilter).sort({ orderIndex: 1, createdAt: 1 }).lean(),
      LessonModel.find(lessonFilter).sort({ orderIndex: 1, createdAt: 1 }).lean(),
      StudyTopicModel.find(studyTopicFilter).sort({ updatedAt: -1 }).lean(),
      StudySectionModel.find(studySectionFilter)
        .sort({ orderIndex: 1, createdAt: 1 })
        .lean(),
    ]);

    return NextResponse.json(
      {
        ok: true,
        serverTime,
        folders: pulledFolders.map((doc) => serializeFolder(doc)),
        reports: pulledReports.map((doc) => serializeReport(doc)),
        inboxItems: pulledInboxItems.map((doc) => serializeInboxItem(doc)),
        courses: pulledCourses.map((doc) => serializeCourse(doc)),
        courseUnits: pulledCourseUnits.map((doc) => serializeCourseUnit(doc)),
        lessons: pulledLessons.map((doc) => serializeLesson(doc)),
        studyTopics: pulledStudyTopics.map((doc) => serializeStudyTopic(doc)),
        studySections: pulledStudySections.map((doc) =>
          serializeStudySection(doc)
        ),
        conflicts,
      },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('POST /api/sync', err);
  }
}
