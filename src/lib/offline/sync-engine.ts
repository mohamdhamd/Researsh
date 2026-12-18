import {
  getCachedUserMeta,
  getLastSyncedAtMeta,
  getOfflineDb,
  META_KEYS,
  type LocalCourseRecord,
  type LocalCourseUnitRecord,
  type LocalFolderRecord,
  type LocalInboxRecord,
  type LocalLessonRecord,
  type LocalReportRecord,
  type LocalStudySectionRecord,
  type LocalStudyTopicRecord,
  type SyncQueueItem,
} from '@/lib/offline/db';
import { flushPendingMediaUploads } from '@/lib/offline/media-vault';
import type {
  CourseItem,
  CourseUnitItem,
  FolderItem,
  InboxItem,
  LessonItem,
  ReportItem,
  StudySectionItem,
  StudyTopicItem,
} from '@/types';

export interface SyncConflictInfo {
  originalClientId: string;
  conflictCopyClientId: string;
  title: string;
}

export type SyncResult =
  | {
      ok: true;
      pushedCount: number;
      pulledCount: number;
      conflicts: SyncConflictInfo[];
      serverTime: string;
    }
  | {
      ok: false;
      reason: 'offline' | 'unauthorized' | 'unconfigured' | 'busy' | 'error';
      message: string;
    };

interface SyncApiResponse {
  ok?: boolean;
  serverTime?: string;
  folders?: FolderItem[];
  reports?: ReportItem[];
  inboxItems?: InboxItem[];
  courses?: CourseItem[];
  courseUnits?: CourseUnitItem[];
  lessons?: LessonItem[];
  studyTopics?: StudyTopicItem[];
  studySections?: StudySectionItem[];
  conflicts?: SyncConflictInfo[];
  syncedFolderIds?: string[];
  syncedReportIds?: string[];
  error?: string;
}

let activeSyncPromise: Promise<SyncResult> | null = null;
let debouncedTimer: number | null = null;

type SyncEventListener = (result: SyncResult) => void;
const syncListeners = new Set<SyncEventListener>();

export function subscribeSyncResults(listener: SyncEventListener): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

function notifySyncListeners(result: SyncResult) {
  for (const listener of syncListeners) {
    try {
      listener(result);
    } catch {
      // Ignore subscriber errors
    }
  }
}

/**
 * Checks if a waiting Service Worker can update cleanly during a manual refresh.
 */
async function checkServiceWorkerUpdates(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) {
      await registration.update();
      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
  } catch {
    // Non-fatal
  }
}

function coalesceQueuedChanges(items: SyncQueueItem[]) {
  const folderChanges = new Map<string, SyncQueueItem>();
  const reportChanges = new Map<string, SyncQueueItem>();
  const inboxChanges = new Map<string, SyncQueueItem>();
  const courseChanges = new Map<string, SyncQueueItem>();
  const unitChanges = new Map<string, SyncQueueItem>();
  const lessonChanges = new Map<string, SyncQueueItem>();
  const studyTopicChanges = new Map<string, SyncQueueItem>();
  const studySectionChanges = new Map<string, SyncQueueItem>();

  for (const item of items) {
    if (item.entityType === 'folder') {
      folderChanges.set(item.clientId, item);
    } else if (item.entityType === 'inbox') {
      inboxChanges.set(item.clientId, item);
    } else if (item.entityType === 'course') {
      courseChanges.set(item.clientId, item);
    } else if (item.entityType === 'courseUnit') {
      unitChanges.set(item.clientId, item);
    } else if (item.entityType === 'lesson') {
      lessonChanges.set(item.clientId, item);
    } else if (item.entityType === 'studyTopic') {
      studyTopicChanges.set(item.clientId, item);
    } else if (item.entityType === 'studySection') {
      studySectionChanges.set(item.clientId, item);
    } else {
      reportChanges.set(item.clientId, item);
    }
  }

  return {
    folders: Array.from(folderChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
    reports: Array.from(reportChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      baseUpdatedAt:
        typeof item.payload.baseUpdatedAt === 'string'
          ? item.payload.baseUpdatedAt
          : null,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
    inboxItems: Array.from(inboxChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
    courses: Array.from(courseChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
    courseUnits: Array.from(unitChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
    lessons: Array.from(lessonChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      baseUpdatedAt:
        typeof item.payload.baseUpdatedAt === 'string'
          ? item.payload.baseUpdatedAt
          : null,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
    studyTopics: Array.from(studyTopicChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
    studySections: Array.from(studySectionChanges.values()).map((item) => ({
      clientId: item.clientId,
      operation: item.operation,
      payload: item.payload,
      updatedAt: item.createdAt,
    })),
  };
}

/**
 * Executes a full two-way delta sync (Push queued changes -> Pull deltas) with concurrency lock
 * and zero data loss on offline/401/network failure.
 */
export async function runFullSync(options?: {
  forceFullPull?: boolean;
  userId?: string;
}): Promise<SyncResult> {
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'offline', message: 'متاح في المتصفح فقط.' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const res: SyncResult = {
      ok: false,
      reason: 'offline',
      message: 'أنت غير متصل بالإنترنت — تعديلاتك محفوظة محليًا بأمان.',
    };
    notifySyncListeners(res);
    return res;
  }

  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  const executor = async (): Promise<SyncResult> => {
    const db = getOfflineDb();
    const cachedUser = await getCachedUserMeta();
    const targetUserId = options?.userId ?? cachedUser?.id;

    if (!targetUserId) {
      return {
        ok: false,
        reason: 'unauthorized',
        message: 'يرجى تسجيل الدخول للمزامنة.',
      };
    }

    // Flush queued offline images/PDFs into GridFS FIRST so metadata carries real `fileId`s
    const mediaFlush = await flushPendingMediaUploads(targetUserId);
    if (mediaFlush.unauthorized) {
      const authRes: SyncResult = {
        ok: false,
        reason: 'unauthorized',
        message: 'انتهت الجلسة — سجل دخولك لمزامنة ملفاتك وتعديلاتك المحفوظة.',
      };
      notifySyncListeners(authRes);
      return authRes;
    }

    const queueSnapshot = await db.syncQueue
      .where('userId')
      .equals(targetUserId)
      .sortBy('id');

    const sentQueueIds = queueSnapshot
      .map((q) => q.id)
      .filter((id): id is number => typeof id === 'number');
    const maxSentQueueId =
      sentQueueIds.length > 0 ? Math.max(...sentQueueIds) : 0;

    const lastSyncedAt = options?.forceFullPull
      ? null
      : await getLastSyncedAtMeta(targetUserId);

    const changes = coalesceQueuedChanges(queueSnapshot);

    try {
      const response = await fetch(`/api/sync?_t=${Date.now()}`, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lastSyncedAt,
          forceFullPull: Boolean(options?.forceFullPull),
          changes,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as SyncApiResponse;

      if (response.status === 401) {
        const result: SyncResult = {
          ok: false,
          reason: 'unauthorized',
          message: 'انتهت الجلسة — سجل دخولك لمزامنة تعديلاتك المحفوظة.',
        };
        notifySyncListeners(result);
        return result;
      }

      if (response.status === 503) {
        const result: SyncResult = {
          ok: false,
          reason: 'unconfigured',
          message: data.error ?? 'قاعدة البيانات غير متاحة حاليًا.',
        };
        notifySyncListeners(result);
        return result;
      }

      if (!response.ok || !data.ok) {
        const errMsg = data.error ?? 'تعذر إتمام المزامنة مع الخادم.';
        await Promise.all(
          sentQueueIds.map((id) =>
            db.syncQueue
              .where('id')
              .equals(id)
              .modify((item) => {
                item.retryCount += 1;
                item.lastError = errMsg;
              })
          )
        );
        const result: SyncResult = { ok: false, reason: 'error', message: errMsg };
        notifySyncListeners(result);
        return result;
      }

      const pulledFolders = Array.isArray(data.folders) ? data.folders : [];
      const pulledReports = Array.isArray(data.reports) ? data.reports : [];
      const pulledInboxItems = Array.isArray(data.inboxItems)
        ? data.inboxItems
        : [];
      const pulledCourses = Array.isArray(data.courses) ? data.courses : [];
      const pulledUnits = Array.isArray(data.courseUnits)
        ? data.courseUnits
        : [];
      const pulledLessons = Array.isArray(data.lessons) ? data.lessons : [];
      const pulledStudyTopics = Array.isArray(data.studyTopics)
        ? data.studyTopics
        : [];
      const pulledStudySections = Array.isArray(data.studySections)
        ? data.studySections
        : [];
      const conflicts = Array.isArray(data.conflicts) ? data.conflicts : [];
      const serverTime = data.serverTime ?? new Date().toISOString();

      // Atomic transaction: remove ONLY queue entries included in this batch snapshot
      // and never overwrite records that received newer local edits while in flight.
      await db.transaction(
        'rw',
        [
          db.reports,
          db.folders,
          db.inboxItems,
          db.courses,
          db.courseUnits,
          db.lessons,
          db.studyTopics,
          db.studySections,
          db.syncQueue,
          db.meta,
        ],
        async () => {
          if (sentQueueIds.length > 0) {
            // Only remove queue items that weren't updated after our snapshot
            for (const qItem of queueSnapshot) {
              if (typeof qItem.id !== 'number') continue;
              const liveItem = await db.syncQueue.get(qItem.id);
              if (
                liveItem &&
                liveItem.createdAt === qItem.createdAt &&
                liveItem.id! <= maxSentQueueId
              ) {
                await db.syncQueue.delete(qItem.id);
              }
            }
          }

          const remainingQueue = await db.syncQueue
            .where('userId')
            .equals(targetUserId)
            .toArray();
          const stillPendingFolders = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'folder')
              .map((q) => q.clientId)
          );
          const stillPendingReports = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'report')
              .map((q) => q.clientId)
          );
          const stillPendingInbox = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'inbox')
              .map((q) => q.clientId)
          );
          const stillPendingCourses = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'course')
              .map((q) => q.clientId)
          );
          const stillPendingUnits = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'courseUnit')
              .map((q) => q.clientId)
          );
          const stillPendingLessons = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'lesson')
              .map((q) => q.clientId)
          );
          const stillPendingTopics = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'studyTopic')
              .map((q) => q.clientId)
          );
          const stillPendingSections = new Set(
            remainingQueue
              .filter((q) => q.entityType === 'studySection')
              .map((q) => q.clientId)
          );

          if (pulledFolders.length > 0) {
            const folderRecords: LocalFolderRecord[] = pulledFolders
              .filter((f) => !stillPendingFolders.has(f.clientId))
              .map((f) => ({
                ...f,
                syncStatus: 'synced',
                baseUpdatedAt: f.updatedAt,
              }));
            if (folderRecords.length > 0) {
              await db.folders.bulkPut(folderRecords);
            }
          }

          if (pulledReports.length > 0) {
            const reportRecords: LocalReportRecord[] = pulledReports
              .filter((r) => !stillPendingReports.has(r.clientId))
              .map((r) => ({
                ...r,
                attachments: r.attachments ?? [],
                structuredSummary: r.structuredSummary ?? null,
                recallCards: r.recallCards ?? [],
                lastReviewedAt: r.lastReviewedAt ?? null,
                personalDecision: r.personalDecision ?? '',
                relatedReportIds: r.relatedReportIds ?? [],
                syncStatus: 'synced',
                baseUpdatedAt: r.updatedAt,
              }));
            if (reportRecords.length > 0) {
              await db.reports.bulkPut(reportRecords);
            }
          }

          if (pulledInboxItems.length > 0) {
            const inboxRecords: LocalInboxRecord[] = pulledInboxItems
              .filter((item) => !stillPendingInbox.has(item.clientId))
              .map((item) => ({
                ...item,
                syncStatus: 'synced',
                baseUpdatedAt: item.updatedAt,
              }));
            if (inboxRecords.length > 0) {
              await db.inboxItems.bulkPut(inboxRecords);
            }
          }

          if (pulledCourses.length > 0) {
            const courseRecords: LocalCourseRecord[] = pulledCourses
              .filter((c) => !stillPendingCourses.has(c.clientId))
              .map((c) => ({
                ...c,
                syncStatus: 'synced',
                baseUpdatedAt: c.updatedAt,
              }));
            if (courseRecords.length > 0) {
              await db.courses.bulkPut(courseRecords);
            }
          }

          if (pulledUnits.length > 0) {
            const unitRecords: LocalCourseUnitRecord[] = pulledUnits
              .filter((u) => !stillPendingUnits.has(u.clientId))
              .map((u) => ({
                ...u,
                syncStatus: 'synced',
                baseUpdatedAt: u.updatedAt,
              }));
            if (unitRecords.length > 0) {
              await db.courseUnits.bulkPut(unitRecords);
            }
          }

          if (pulledLessons.length > 0) {
            const lessonRecords: LocalLessonRecord[] = pulledLessons
              .filter((l) => !stillPendingLessons.has(l.clientId))
              .map((l) => ({
                ...l,
                extractedFormulas: l.extractedFormulas ?? [],
                quiz: l.quiz ?? [],
                teachingPrep: l.teachingPrep ?? {},
                references: l.references ?? [],
                notes: l.notes ?? [],
                linkedReportClientIds: l.linkedReportClientIds ?? [],
                syncStatus: 'synced',
                baseUpdatedAt: l.updatedAt,
              }));
            if (lessonRecords.length > 0) {
              await db.lessons.bulkPut(lessonRecords);
            }
          }

          if (pulledStudyTopics.length > 0) {
            const topicRecords: LocalStudyTopicRecord[] = pulledStudyTopics
              .filter((t) => !stillPendingTopics.has(t.clientId))
              .map((t) => ({
                ...t,
                syncStatus: 'synced',
                baseUpdatedAt: t.updatedAt,
              }));
            if (topicRecords.length > 0) {
              await db.studyTopics.bulkPut(topicRecords);
            }
          }

          if (pulledStudySections.length > 0) {
            const secRecords: LocalStudySectionRecord[] = pulledStudySections
              .filter((s) => !stillPendingSections.has(s.clientId))
              .map((s) => ({
                ...s,
                keyTakeaways: s.keyTakeaways ?? [],
                quickCheck: s.quickCheck ?? [],
                notes: s.notes ?? [],
                references: s.references ?? [],
                syncStatus: 'synced',
                baseUpdatedAt: s.updatedAt,
              }));
            if (secRecords.length > 0) {
              await db.studySections.bulkPut(secRecords);
            }
          }

          await db.meta.put({
            key: META_KEYS.lastSyncedAtForUser(targetUserId),
            value: serverTime,
          });
        }
      );

      if (options?.forceFullPull) {
        await checkServiceWorkerUpdates();
      }

      const successResult: SyncResult = {
        ok: true,
        pushedCount:
          changes.folders.length +
          changes.reports.length +
          changes.inboxItems.length +
          changes.courses.length +
          changes.courseUnits.length +
          changes.lessons.length +
          changes.studyTopics.length +
          changes.studySections.length,
        pulledCount:
          pulledFolders.length +
          pulledReports.length +
          pulledInboxItems.length +
          pulledCourses.length +
          pulledUnits.length +
          pulledLessons.length +
          pulledStudyTopics.length +
          pulledStudySections.length,
        conflicts,
        serverTime,
      };
      notifySyncListeners(successResult);
      return successResult;
    } catch {
      const result: SyncResult = {
        ok: false,
        reason: 'error',
        message: 'فشل الاتصال بالخادم — تعديلاتك لا تزال محفوظة محليًا.',
      };
      notifySyncListeners(result);
      return result;
    }
  };

  activeSyncPromise = executor().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

/**
 * Schedules a non-blocking background sync after local mutations (debounced 1.5s).
 */
export function scheduleDebouncedSync(userId?: string, delayMs = 1500): void {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  if (debouncedTimer !== null) {
    window.clearTimeout(debouncedTimer);
  }

  debouncedTimer = window.setTimeout(() => {
    debouncedTimer = null;
    void runFullSync({ userId });
  }, delayMs);
}
