import { z } from 'zod';
import {
  getOfflineDb,
  type LocalFolderRecord,
  type LocalInboxRecord,
  type LocalReportRecord,
} from '@/lib/offline/db';
import { scheduleDebouncedSync } from '@/lib/offline/sync-engine';
import {
  RecallCardSchema,
  ReportAttachmentSchema,
  ReportNoteSchema,
  ReportReferenceSchema,
  StructuredSummaryRecordSchema,
} from '@/lib/validators';
import type { FolderItem, InboxItem, ReportItem } from '@/types';

const BackupFolderRecordSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(80),
  color: z.string().trim().optional().default('#0F766E'),
  isDeleted: z.boolean().optional().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const BackupReportRecordSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  folderId: z.string().trim().nullable().optional().default(null),
  title: z.string().trim().min(1).max(300),
  summary: z.string().optional().default(''),
  structuredSummary: StructuredSummaryRecordSchema.optional().default(null),
  tags: z.array(z.string()).optional().default([]),
  status: z.enum(['new', 'studying', 'completed']).optional().default('new'),
  contentJson: z.unknown().optional().default(null),
  plainText: z.string().optional().default(''),
  references: z.array(ReportReferenceSchema).optional().default([]),
  notes: z.array(ReportNoteSchema).optional().default([]),
  attachments: z.array(ReportAttachmentSchema).optional().default([]),
  recallCards: z.array(RecallCardSchema).optional().default([]),
  lastReviewedAt: z.string().nullable().optional().default(null),
  personalDecision: z.string().optional().default(''),
  relatedReportIds: z.array(z.string()).optional().default([]),
  version: z.number().int().min(1).optional().default(1),
  isDeleted: z.boolean().optional().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const BackupInboxRecordSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  kind: z.enum(['thought', 'link', 'image']).optional().default('thought'),
  content: z.string().optional().default(''),
  url: z.string().optional().default(''),
  attachmentId: z.string().nullable().optional().default(null),
  inlineThumbnail: z.string().optional().default(''),
  status: z.enum(['open', 'converted', 'archived']).optional().default('open'),
  convertedReportClientId: z.string().nullable().optional().default(null),
  isDeleted: z.boolean().optional().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export const ResearchBackupEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  app: z.string().optional(),
  folders: z.array(BackupFolderRecordSchema).default([]),
  reports: z.array(BackupReportRecordSchema).default([]),
  inboxItems: z.array(BackupInboxRecordSchema).optional().default([]),
});

export type ValidatedBackupEnvelope = z.infer<typeof ResearchBackupEnvelopeSchema>;
export type BackupRestoreMode = 'merge_safe' | 'duplicate_new';

export interface RestorePlanSummary {
  foldersAdded: number;
  foldersUpdated: number;
  reportsAdded: number;
  reportsUpdated: number;
  inboxAdded: number;
  inboxUpdated: number;
  foldersToPut: LocalFolderRecord[];
  reportsToPut: LocalReportRecord[];
  inboxToPut: LocalInboxRecord[];
}

export function parseBackupEnvelopeJson(rawJson: string):
  | { ok: true; data: ValidatedBackupEnvelope }
  | { ok: false; error: string } {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'الملف ليس بصيغة JSON صالحة.' };
  }

  const res = ResearchBackupEnvelopeSchema.safeParse(parsedJson);
  if (!res.success) {
    return {
      ok: false,
      error:
        'تنسيق ملف النسخة الاحتياطية غير متوافق مع التطبيق (تأكد من وجود schemaVersion: 1).',
    };
  }

  return { ok: true, data: res.data };
}

export function buildFullBackupPayload(params: {
  folders: FolderItem[];
  reports: ReportItem[];
  inboxItems: InboxItem[];
}) {
  return {
    schemaVersion: 1 as const,
    app: 'research-vault',
    exportedAt: new Date().toISOString(),
    folders: params.folders.filter((f) => !f.isDeleted),
    reports: params.reports.filter((r) => !r.isDeleted),
    inboxItems: params.inboxItems.filter((item) => !item.isDeleted),
  };
}

function makeUuidFallback(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `rest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeBackupReportArrays(
  r: ValidatedBackupEnvelope['reports'][number],
  now: string
) {
  return {
    references: (r.references ?? []).map((ref) => ({
      ...ref,
      createdAt: ref.createdAt ?? now,
    })),
    notes: (r.notes ?? []).map((note) => ({
      ...note,
      createdAt: note.createdAt ?? now,
      updatedAt: note.updatedAt ?? now,
    })),
    attachments: (r.attachments ?? []).map((att) => ({
      ...att,
      createdAt: att.createdAt ?? now,
    })),
    recallCards: (r.recallCards ?? []).map((card) => ({
      ...card,
      lastReviewedAt: card.lastReviewedAt ?? null,
    })),
  };
}

/**
 * Pure deterministic planner for Merge Safe or Duplicate As New restore (testable in Node & Browser).
 */
export function planBackupRestore(params: {
  userId: string;
  envelope: ValidatedBackupEnvelope;
  existingFolders: FolderItem[];
  existingReports: ReportItem[];
  existingInbox: InboxItem[];
  mode: BackupRestoreMode;
  idGenerator?: () => string;
}): RestorePlanSummary {
  const now = new Date().toISOString();
  const nextUuid = params.idGenerator ?? makeUuidFallback;

  const existingFolderMap = new Map(
    params.existingFolders.map((f) => [f.clientId, f])
  );
  const existingReportMap = new Map(
    params.existingReports.map((r) => [r.clientId, r])
  );
  const existingInboxMap = new Map(
    params.existingInbox.map((i) => [i.clientId, i])
  );

  const foldersToPut: LocalFolderRecord[] = [];
  const reportsToPut: LocalReportRecord[] = [];
  const inboxToPut: LocalInboxRecord[] = [];

  let foldersAdded = 0;
  let foldersUpdated = 0;
  let reportsAdded = 0;
  let reportsUpdated = 0;
  let inboxAdded = 0;
  let inboxUpdated = 0;

  if (params.mode === 'duplicate_new') {
    const folderIdMap = new Map<string, string>();
    const reportIdMap = new Map<string, string>();

    for (const f of params.envelope.folders) {
      if (f.isDeleted) continue;
      const freshId = nextUuid();
      folderIdMap.set(f.clientId, freshId);
      foldersToPut.push({
        _id: freshId,
        clientId: freshId,
        userId: params.userId,
        name: f.name,
        color: f.color ?? '#0F766E',
        isDeleted: false,
        createdAt: f.createdAt ?? now,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: null,
      });
      foldersAdded += 1;
    }

    for (const r of params.envelope.reports) {
      if (r.isDeleted) continue;
      reportIdMap.set(r.clientId, nextUuid());
    }

    for (const r of params.envelope.reports) {
      if (r.isDeleted) continue;
      const freshId = reportIdMap.get(r.clientId) ?? nextUuid();
      const arrays = normalizeBackupReportArrays(r, now);
      reportsToPut.push({
        _id: freshId,
        clientId: freshId,
        userId: params.userId,
        folderId: r.folderId ? folderIdMap.get(r.folderId) ?? null : null,
        title: r.title,
        summary: r.summary ?? '',
        structuredSummary: r.structuredSummary
          ? {
              ...r.structuredSummary,
              updatedAt: r.structuredSummary.updatedAt ?? now,
            }
          : null,
        tags: r.tags ?? [],
        status: r.status ?? 'new',
        contentJson: r.contentJson ?? null,
        plainText: r.plainText ?? '',
        references: arrays.references,
        notes: arrays.notes,
        attachments: arrays.attachments,
        recallCards: arrays.recallCards,
        lastReviewedAt: r.lastReviewedAt ?? null,
        personalDecision: r.personalDecision ?? '',
        relatedReportIds: (r.relatedReportIds ?? [])
          .map((oldId) => reportIdMap.get(oldId))
          .filter((mapped): mapped is string => Boolean(mapped) && mapped !== freshId),
        version: 1,
        isDeleted: false,
        createdAt: r.createdAt ?? now,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: null,
      });
      reportsAdded += 1;
    }

    for (const item of params.envelope.inboxItems) {
      if (item.isDeleted) continue;
      const freshId = nextUuid();
      inboxToPut.push({
        _id: freshId,
        clientId: freshId,
        userId: params.userId,
        kind: item.kind ?? 'thought',
        content: item.content ?? '',
        url: item.url ?? '',
        attachmentId: item.attachmentId ?? null,
        inlineThumbnail: item.inlineThumbnail ?? '',
        status: item.status ?? 'open',
        convertedReportClientId: item.convertedReportClientId
          ? reportIdMap.get(item.convertedReportClientId) ?? null
          : null,
        isDeleted: false,
        createdAt: item.createdAt ?? now,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: null,
      });
      inboxAdded += 1;
    }

    return {
      foldersAdded,
      foldersUpdated,
      reportsAdded,
      reportsUpdated,
      inboxAdded,
      inboxUpdated,
      foldersToPut,
      reportsToPut,
      inboxToPut,
    };
  }

  // mode === 'merge_safe': Never delete local items; add missing and update only if incoming is strictly newer or local was soft-deleted
  for (const f of params.envelope.folders) {
    if (f.isDeleted) continue;
    const existing = existingFolderMap.get(f.clientId);
    const incomingMs = new Date(f.updatedAt ?? 0).getTime();
    const existingMs = existing ? new Date(existing.updatedAt).getTime() : 0;

    if (!existing) {
      foldersToPut.push({
        _id: f.clientId,
        clientId: f.clientId,
        userId: params.userId,
        name: f.name,
        color: f.color ?? '#0F766E',
        isDeleted: false,
        createdAt: f.createdAt ?? now,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: null,
      });
      foldersAdded += 1;
    } else if (existing.isDeleted || incomingMs > existingMs) {
      foldersToPut.push({
        ...existing,
        name: f.name,
        color: f.color ?? existing.color,
        isDeleted: false,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: existing.updatedAt,
      });
      foldersUpdated += 1;
    }
  }

  for (const r of params.envelope.reports) {
    if (r.isDeleted) continue;
    const existing = existingReportMap.get(r.clientId);
    const incomingMs = new Date(r.updatedAt ?? 0).getTime();
    const existingMs = existing ? new Date(existing.updatedAt).getTime() : 0;

    if (!existing) {
      const arrays = normalizeBackupReportArrays(r, now);
      reportsToPut.push({
        _id: r.clientId,
        clientId: r.clientId,
        userId: params.userId,
        folderId: r.folderId ?? null,
        title: r.title,
        summary: r.summary ?? '',
        structuredSummary: r.structuredSummary
          ? {
              ...r.structuredSummary,
              updatedAt: r.structuredSummary.updatedAt ?? now,
            }
          : null,
        tags: r.tags ?? [],
        status: r.status ?? 'new',
        contentJson: r.contentJson ?? null,
        plainText: r.plainText ?? '',
        references: arrays.references,
        notes: arrays.notes,
        attachments: arrays.attachments,
        recallCards: arrays.recallCards,
        lastReviewedAt: r.lastReviewedAt ?? null,
        personalDecision: r.personalDecision ?? '',
        relatedReportIds: r.relatedReportIds ?? [],
        version: r.version ?? 1,
        isDeleted: false,
        createdAt: r.createdAt ?? now,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: null,
      });
      reportsAdded += 1;
    } else if (existing.isDeleted || incomingMs > existingMs) {
      const arrays = normalizeBackupReportArrays(r, now);
      reportsToPut.push({
        ...existing,
        folderId: r.folderId ?? null,
        title: r.title,
        summary: r.summary ?? '',
        structuredSummary: r.structuredSummary
          ? {
              ...r.structuredSummary,
              updatedAt: r.structuredSummary.updatedAt ?? now,
            }
          : null,
        tags: r.tags ?? [],
        status: r.status ?? 'new',
        contentJson: r.contentJson ?? null,
        plainText: r.plainText ?? '',
        references: arrays.references,
        notes: arrays.notes,
        attachments: arrays.attachments,
        recallCards: arrays.recallCards,
        lastReviewedAt: r.lastReviewedAt ?? null,
        personalDecision: r.personalDecision ?? '',
        relatedReportIds: r.relatedReportIds ?? [],
        version: existing.version + 1,
        isDeleted: false,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: existing.updatedAt,
      });
      reportsUpdated += 1;
    }
  }

  for (const item of params.envelope.inboxItems) {
    if (item.isDeleted) continue;
    const existing = existingInboxMap.get(item.clientId);
    const incomingMs = new Date(item.updatedAt ?? 0).getTime();
    const existingMs = existing ? new Date(existing.updatedAt).getTime() : 0;

    if (!existing) {
      inboxToPut.push({
        _id: item.clientId,
        clientId: item.clientId,
        userId: params.userId,
        kind: item.kind ?? 'thought',
        content: item.content ?? '',
        url: item.url ?? '',
        attachmentId: item.attachmentId ?? null,
        inlineThumbnail: item.inlineThumbnail ?? '',
        status: item.status ?? 'open',
        convertedReportClientId: item.convertedReportClientId ?? null,
        isDeleted: false,
        createdAt: item.createdAt ?? now,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: null,
      });
      inboxAdded += 1;
    } else if (existing.isDeleted || incomingMs > existingMs) {
      inboxToPut.push({
        ...existing,
        kind: item.kind ?? existing.kind,
        content: item.content ?? existing.content,
        url: item.url ?? existing.url,
        attachmentId: item.attachmentId ?? existing.attachmentId,
        inlineThumbnail: item.inlineThumbnail ?? existing.inlineThumbnail,
        status: item.status ?? existing.status,
        convertedReportClientId:
          item.convertedReportClientId ?? existing.convertedReportClientId,
        isDeleted: false,
        updatedAt: now,
        syncStatus: 'pending',
        baseUpdatedAt: existing.updatedAt,
      });
      inboxUpdated += 1;
    }
  }

  return {
    foldersAdded,
    foldersUpdated,
    reportsAdded,
    reportsUpdated,
    inboxAdded,
    inboxUpdated,
    foldersToPut,
    reportsToPut,
    inboxToPut,
  };
}

export async function exportWorkspaceToJsonFile(userId: string): Promise<{
  foldersCount: number;
  reportsCount: number;
  inboxCount: number;
}> {
  const db = getOfflineDb();
  const [folders, reports, inboxItems] = await Promise.all([
    db.folders.where('userId').equals(userId).toArray(),
    db.reports.where('userId').equals(userId).toArray(),
    db.inboxItems.where('userId').equals(userId).toArray(),
  ]);

  const payload = buildFullBackupPayload({ folders, reports, inboxItems });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `research-backup-${dateStamp}.json`;

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {
    foldersCount: payload.folders.length,
    reportsCount: payload.reports.length,
    inboxCount: payload.inboxItems.length,
  };
}

export async function restoreBackupJsonIntoDexie(params: {
  userId: string;
  rawJson: string;
  mode: BackupRestoreMode;
}): Promise<
  | { ok: true; summary: RestorePlanSummary }
  | { ok: false; error: string }
> {
  const parsed = parseBackupEnvelopeJson(params.rawJson);
  if (!parsed.ok) {
    return parsed;
  }

  const db = getOfflineDb();
  const [existingFolders, existingReports, existingInbox] = await Promise.all([
    db.folders.where('userId').equals(params.userId).toArray(),
    db.reports.where('userId').equals(params.userId).toArray(),
    db.inboxItems.where('userId').equals(params.userId).toArray(),
  ]);

  const plan = planBackupRestore({
    userId: params.userId,
    envelope: parsed.data,
    existingFolders,
    existingReports,
    existingInbox,
    mode: params.mode,
  });

  const now = new Date().toISOString();

  await db.transaction(
    'rw',
    db.folders,
    db.reports,
    db.inboxItems,
    db.syncQueue,
    async () => {
      if (plan.foldersToPut.length > 0) {
        await db.folders.bulkPut(plan.foldersToPut);
        for (const f of plan.foldersToPut) {
          await db.syncQueue.add({
            userId: params.userId,
            entityType: 'folder',
            clientId: f.clientId,
            operation: 'upsert',
            payload: { name: f.name, color: f.color, isDeleted: false },
            createdAt: now,
            retryCount: 0,
            lastError: null,
          });
        }
      }

      if (plan.reportsToPut.length > 0) {
        await db.reports.bulkPut(plan.reportsToPut);
        for (const r of plan.reportsToPut) {
          await db.syncQueue.add({
            userId: params.userId,
            entityType: 'report',
            clientId: r.clientId,
            operation: 'upsert',
            payload: {
              folderId: r.folderId,
              title: r.title,
              summary: r.summary,
              structuredSummary: r.structuredSummary ?? null,
              tags: r.tags,
              status: r.status,
              contentJson: r.contentJson,
              plainText: r.plainText,
              references: r.references,
              notes: r.notes,
              attachments: r.attachments,
              recallCards: r.recallCards,
              lastReviewedAt: r.lastReviewedAt,
              personalDecision: r.personalDecision,
              relatedReportIds: r.relatedReportIds,
              baseUpdatedAt: r.baseUpdatedAt,
            },
            createdAt: now,
            retryCount: 0,
            lastError: null,
          });
        }
      }

      if (plan.inboxToPut.length > 0) {
        await db.inboxItems.bulkPut(plan.inboxToPut);
        for (const item of plan.inboxToPut) {
          await db.syncQueue.add({
            userId: params.userId,
            entityType: 'inbox',
            clientId: item.clientId,
            operation: 'upsert',
            payload: {
              kind: item.kind,
              content: item.content,
              url: item.url,
              attachmentId: item.attachmentId,
              inlineThumbnail: item.inlineThumbnail,
              status: item.status,
              convertedReportClientId: item.convertedReportClientId,
              isDeleted: false,
            },
            createdAt: now,
            retryCount: 0,
            lastError: null,
          });
        }
      }
    }
  );

  scheduleDebouncedSync(params.userId, 500);
  return { ok: true, summary: plan };
}
