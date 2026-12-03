'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import {
  getOfflineDb,
  type LocalFolderRecord,
  type LocalReportRecord,
} from '@/lib/offline/db';
import { scheduleDebouncedSync } from '@/lib/offline/sync-engine';
import type {
  FolderItem,
  ReportAttachmentItem,
  ReportItem,
  ReportNoteItem,
  ReportReferenceItem,
  ReportStatus,
} from '@/types';

function createLocalUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `loc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function enqueueOrCoalesce(params: {
  userId: string;
  entityType: 'report' | 'folder';
  clientId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
}) {
  const db = getOfflineDb();
  const now = new Date().toISOString();

  await db.transaction('rw', db.syncQueue, async () => {
    const existing = await db.syncQueue
      .where('clientId')
      .equals(params.clientId)
      .filter(
        (q) =>
          q.userId === params.userId && q.entityType === params.entityType
      )
      .first();

    if (existing && typeof existing.id === 'number') {
      // Preserve earliest baseUpdatedAt if coalescing multiple offline edits
      const preservedBase =
        typeof existing.payload?.baseUpdatedAt === 'string'
          ? existing.payload.baseUpdatedAt
          : params.payload.baseUpdatedAt;

      await db.syncQueue.update(existing.id, {
        operation: params.operation,
        payload: {
          ...existing.payload,
          ...params.payload,
          ...(preservedBase !== undefined ? { baseUpdatedAt: preservedBase } : {}),
        },
        createdAt: now,
        lastError: null,
      });
    } else {
      await db.syncQueue.add({
        userId: params.userId,
        entityType: params.entityType,
        clientId: params.clientId,
        operation: params.operation,
        payload: params.payload,
        createdAt: now,
        retryCount: 0,
        lastError: null,
      });
    }
  });
}

/**
 * Seeds Dexie cleanly with SSR snapshot data without clobbering unsynced local mutations.
 */
export async function hydrateWorkspaceIntoDexie(
  userId: string,
  folders: FolderItem[],
  reports: ReportItem[]
): Promise<void> {
  if (typeof window === 'undefined' || !userId) return;
  if (folders.length === 0 && reports.length === 0) return;

  const db = getOfflineDb();
  await db.transaction('rw', db.folders, db.reports, db.syncQueue, async () => {
    const queued = await db.syncQueue
      .where('userId')
      .equals(userId)
      .toArray();
    const pendingFolders = new Set(
      queued.filter((q) => q.entityType === 'folder').map((q) => q.clientId)
    );
    const pendingReports = new Set(
      queued.filter((q) => q.entityType === 'report').map((q) => q.clientId)
    );

    const safeFolders: LocalFolderRecord[] = folders
      .filter((f) => !pendingFolders.has(f.clientId))
      .map((f) => ({
        ...f,
        syncStatus: 'synced',
        baseUpdatedAt: f.updatedAt,
      }));
    if (safeFolders.length > 0) {
      await db.folders.bulkPut(safeFolders);
    }

    const safeReports: LocalReportRecord[] = reports
      .filter((r) => !pendingReports.has(r.clientId))
      .map((r) => ({
        ...r,
        attachments: r.attachments ?? [],
        syncStatus: 'synced',
        baseUpdatedAt: r.updatedAt,
      }));
    if (safeReports.length > 0) {
      await db.reports.bulkPut(safeReports);
    }
  });
}

export async function hydrateSingleReportIntoDexie(
  userId: string,
  report: ReportItem,
  folders: FolderItem[]
): Promise<void> {
  await hydrateWorkspaceIntoDexie(userId, folders, [report]);
}

/**
 * Instant live Dexie query for active user folders.
 */
export function useLiveUserFolders(
  userId: string | undefined,
  fallbackFolders: FolderItem[] = []
): { folders: FolderItem[]; loading: boolean } {
  const result = useLiveQuery(async () => {
    if (!userId) return [];
    const rows = await getOfflineDb()
      .folders.where('userId')
      .equals(userId)
      .filter((f) => !f.isDeleted)
      .toArray();
    rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return rows;
  }, [userId]);

  if (result === undefined) {
    return { folders: fallbackFolders, loading: Boolean(userId) };
  }
  return { folders: result, loading: false };
}

/**
 * Instant live Dexie query for active user reports.
 */
export function useLiveUserReports(
  userId: string | undefined,
  fallbackReports: ReportItem[] = []
): { reports: LocalReportRecord[]; loading: boolean } {
  const result = useLiveQuery(async () => {
    if (!userId) return [];
    const rows = await getOfflineDb()
      .reports.where('userId')
      .equals(userId)
      .filter((r) => !r.isDeleted)
      .toArray();
    rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return rows;
  }, [userId]);

  if (result === undefined) {
    const mappedFallback: LocalReportRecord[] = fallbackReports.map((r) => ({
      ...r,
      syncStatus: 'synced',
      baseUpdatedAt: r.updatedAt,
    }));
    return { reports: mappedFallback, loading: Boolean(userId) };
  }
  return { reports: result, loading: false };
}

/**
 * Instant live Dexie query for a single report by clientId or _id.
 */
export function useLiveSingleReport(
  userId: string | undefined,
  reportId: string
): { report: LocalReportRecord | null | undefined } {
  const result = useLiveQuery(async () => {
    if (!userId || !reportId) return null;
    const db = getOfflineDb();
    const byClient = await db.reports.get(reportId);
    if (byClient && byClient.userId === userId && !byClient.isDeleted) {
      return byClient;
    }
    const match = await db.reports
      .where('userId')
      .equals(userId)
      .filter((r) => !r.isDeleted && (r._id === reportId || r.clientId === reportId))
      .first();
    return match ?? null;
  }, [userId, reportId]);

  return { report: result };
}

/**
 * Live count of queued offline writes waiting for server synchronization.
 */
export function usePendingSyncCount(userId: string | undefined): number {
  const count = useLiveQuery(async () => {
    if (!userId) return 0;
    return getOfflineDb().syncQueue.where('userId').equals(userId).count();
  }, [userId]);

  return count ?? 0;
}

/**
 * Instant 0ms offline search across titles, summaries, tags, full text, references, and notes.
 */
export function matchesOfflineSearch(
  report: Pick<
    ReportItem,
    'title' | 'summary' | 'tags' | 'plainText' | 'references' | 'notes'
  > & { attachments?: ReportAttachmentItem[] },
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const refText = report.references
    .map((r) => `${r.title} ${r.summary} ${r.url}`)
    .join(' ');
  const noteText = report.notes
    .map((n) => `${n.quote} ${n.noteText}`)
    .join(' ');
  const attText = (report.attachments ?? [])
    .map((a) => `${a.title} ${a.caption ?? ''}`)
    .join(' ');

  const haystack = [
    report.title,
    report.summary,
    report.tags.join(' '),
    report.plainText,
    refText,
    noteText,
    attText,
  ]
    .join(' ')
    .toLowerCase();

  return haystack.includes(q);
}

// ==========================================
// LOCAL-FIRST WRITE MUTATIONS
// ==========================================

export async function createFolderLocalFirst(params: {
  userId: string;
  name: string;
  color: string;
}): Promise<LocalFolderRecord> {
  const db = getOfflineDb();
  const clientId = createLocalUuid();
  const now = new Date().toISOString();

  const record: LocalFolderRecord = {
    _id: clientId,
    clientId,
    userId: params.userId,
    name: params.name.trim(),
    color: params.color,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt: null,
  };

  await db.folders.put(record);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'folder',
    clientId,
    operation: 'upsert',
    payload: {
      name: record.name,
      color: record.color,
      baseUpdatedAt: null,
    },
  });

  scheduleDebouncedSync(params.userId);
  return record;
}

export async function updateFolderLocalFirst(params: {
  userId: string;
  clientId: string;
  name: string;
  color: string;
}): Promise<LocalFolderRecord | null> {
  const db = getOfflineDb();
  const existing = await db.folders.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return null;

  const now = new Date().toISOString();
  const baseUpdatedAt =
    existing.syncStatus === 'synced'
      ? existing.updatedAt
      : existing.baseUpdatedAt;

  const updated: LocalFolderRecord = {
    ...existing,
    name: params.name.trim(),
    color: params.color,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt,
  };

  await db.folders.put(updated);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'folder',
    clientId: params.clientId,
    operation: 'upsert',
    payload: {
      name: updated.name,
      color: updated.color,
      baseUpdatedAt,
    },
  });

  scheduleDebouncedSync(params.userId);
  return updated;
}

export async function softDeleteFolderLocalFirst(params: {
  userId: string;
  clientId: string;
}): Promise<void> {
  const db = getOfflineDb();
  const existing = await db.folders.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return;

  const now = new Date().toISOString();
  const baseUpdatedAt =
    existing.syncStatus === 'synced'
      ? existing.updatedAt
      : existing.baseUpdatedAt;

  await db.folders.put({
    ...existing,
    isDeleted: true,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt,
  });

  // Unfile local child reports identically to server behavior
  const childReports = await db.reports
    .where('userId')
    .equals(params.userId)
    .filter(
      (r) =>
        !r.isDeleted &&
        (r.folderId === existing.clientId || r.folderId === existing._id)
    )
    .toArray();

  for (const rep of childReports) {
    await patchReportLocalFirst({
      userId: params.userId,
      clientId: rep.clientId,
      patch: { folderId: null },
    });
  }

  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'folder',
    clientId: params.clientId,
    operation: 'delete',
    payload: { isDeleted: true, baseUpdatedAt },
  });

  scheduleDebouncedSync(params.userId);
}

export async function createReportLocalFirst(params: {
  userId: string;
  folderId?: string | null;
  title: string;
  summary?: string;
  tags?: string[];
  status?: ReportStatus;
  contentJson?: unknown;
  plainText?: string;
  references?: ReportReferenceItem[];
  notes?: ReportNoteItem[];
  attachments?: ReportAttachmentItem[];
}): Promise<LocalReportRecord> {
  const db = getOfflineDb();
  const clientId = createLocalUuid();
  const now = new Date().toISOString();
  const uniqueTags = Array.from(
    new Set((params.tags ?? []).map((t) => t.trim()).filter(Boolean))
  );

  const record: LocalReportRecord = {
    _id: clientId,
    clientId,
    userId: params.userId,
    folderId: params.folderId ?? null,
    title: params.title.trim(),
    summary: (params.summary ?? '').trim(),
    tags: uniqueTags,
    status: params.status ?? 'new',
    contentJson: params.contentJson ?? null,
    plainText: params.plainText ?? '',
    references: params.references ?? [],
    notes: params.notes ?? [],
    attachments: params.attachments ?? [],
    version: 1,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt: null,
  };

  await db.reports.put(record);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'report',
    clientId,
    operation: 'upsert',
    payload: {
      folderId: record.folderId,
      title: record.title,
      summary: record.summary,
      tags: record.tags,
      status: record.status,
      contentJson: record.contentJson,
      plainText: record.plainText,
      references: record.references,
      notes: record.notes,
      attachments: record.attachments,
      baseUpdatedAt: null,
    },
  });

  scheduleDebouncedSync(params.userId);
  return record;
}

export async function patchReportLocalFirst(params: {
  userId: string;
  clientId: string;
  patch: Partial<{
    folderId: string | null;
    title: string;
    summary: string;
    tags: string[];
    status: ReportStatus;
    contentJson: unknown;
    plainText: string;
    references: ReportReferenceItem[];
    notes: ReportNoteItem[];
    attachments: ReportAttachmentItem[];
  }>;
}): Promise<LocalReportRecord | null> {
  const db = getOfflineDb();
  const existing = await db.reports.get(params.clientId);
  if (!existing || existing.userId !== params.userId || existing.isDeleted) {
    return null;
  }

  const now = new Date().toISOString();
  const baseUpdatedAt =
    existing.syncStatus === 'synced'
      ? existing.updatedAt
      : existing.baseUpdatedAt;

  const cleanTags =
    params.patch.tags !== undefined
      ? Array.from(new Set(params.patch.tags.map((t) => t.trim()).filter(Boolean)))
      : existing.tags;

  const updated: LocalReportRecord = {
    ...existing,
    ...(params.patch.folderId !== undefined
      ? { folderId: params.patch.folderId }
      : {}),
    ...(params.patch.title !== undefined
      ? { title: params.patch.title.trim() }
      : {}),
    ...(params.patch.summary !== undefined
      ? { summary: params.patch.summary }
      : {}),
    tags: cleanTags,
    ...(params.patch.status !== undefined
      ? { status: params.patch.status }
      : {}),
    ...(params.patch.contentJson !== undefined
      ? { contentJson: params.patch.contentJson }
      : {}),
    ...(params.patch.plainText !== undefined
      ? { plainText: params.patch.plainText }
      : {}),
    ...(params.patch.references !== undefined
      ? { references: params.patch.references }
      : {}),
    ...(params.patch.notes !== undefined
      ? { notes: params.patch.notes }
      : {}),
    ...(params.patch.attachments !== undefined
      ? { attachments: params.patch.attachments }
      : {}),
    version: existing.version + 1,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt,
  };

  await db.reports.put(updated);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'report',
    clientId: params.clientId,
    operation: 'upsert',
    payload: {
      folderId: updated.folderId,
      title: updated.title,
      summary: updated.summary,
      tags: updated.tags,
      status: updated.status,
      contentJson: updated.contentJson,
      plainText: updated.plainText,
      references: updated.references,
      notes: updated.notes,
      attachments: updated.attachments ?? [],
      baseUpdatedAt,
    },
  });

  scheduleDebouncedSync(params.userId);
  return updated;
}

export async function softDeleteReportLocalFirst(params: {
  userId: string;
  clientId: string;
}): Promise<void> {
  const db = getOfflineDb();
  const existing = await db.reports.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return;

  const now = new Date().toISOString();
  const baseUpdatedAt =
    existing.syncStatus === 'synced'
      ? existing.updatedAt
      : existing.baseUpdatedAt;

  await db.reports.put({
    ...existing,
    isDeleted: true,
    version: existing.version + 1,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt,
  });

  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'report',
    clientId: params.clientId,
    operation: 'delete',
    payload: { isDeleted: true, baseUpdatedAt },
  });

  scheduleDebouncedSync(params.userId);
}

export async function getQueuedChangesCount(userId?: string): Promise<number> {
  if (typeof window === 'undefined' || !userId) return 0;
  try {
    return await getOfflineDb().syncQueue.where('userId').equals(userId).count();
  } catch {
    return 0;
  }
}

export async function clearSensitiveIndexedDbData(): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = getOfflineDb();
  await db.transaction(
    'rw',
    db.reports,
    db.folders,
    db.syncQueue,
    db.meta,
    db.mediaBlobs,
    async () => {
      await db.reports.clear();
      await db.folders.clear();
      await db.syncQueue.clear();
      await db.meta.clear();
      await db.mediaBlobs.clear();
    }
  );
}
