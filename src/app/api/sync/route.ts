import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { serializeFolder, serializeReport } from '@/lib/serializers';
import {
  ReportAttachmentSchema,
  ReportNoteSchema,
  ReportReferenceSchema,
} from '@/lib/validators';
import { FolderModel } from '@/models/Folder';
import { ReportModel } from '@/models/Report';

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
    summary: z.string().trim().max(1500).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
    status: z.enum(['new', 'studying', 'completed']).optional(),
    contentJson: z.unknown().optional(),
    plainText: z.string().max(500000).optional(),
    references: z.array(ReportReferenceSchema).max(100).optional(),
    notes: z.array(ReportNoteSchema).max(200).optional(),
    attachments: z.array(ReportAttachmentSchema).max(150).optional(),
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
    })
    .optional()
    .default({ folders: [], reports: [] }),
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
            summary: rChange.payload.summary ?? existing.summary ?? '',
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
        summary: rChange.payload.summary ?? existing?.summary ?? '',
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
    } else {
      folderFilter.isDeleted = false;
      reportFilter.isDeleted = false;
    }

    const [pulledFolders, pulledReports] = await Promise.all([
      FolderModel.find(folderFilter).sort({ createdAt: 1 }).lean(),
      ReportModel.find(reportFilter).sort({ updatedAt: -1 }).lean(),
    ]);

    return NextResponse.json(
      {
        ok: true,
        serverTime,
        folders: pulledFolders.map((doc) => serializeFolder(doc)),
        reports: pulledReports.map((doc) => serializeReport(doc)),
        conflicts,
      },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('POST /api/sync', err);
  }
}
