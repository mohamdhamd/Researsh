import Dexie, { type Table } from 'dexie';
import type {
  AuthUser,
  CourseItem,
  CourseUnitItem,
  FolderItem,
  InboxItem,
  LessonItem,
  ReportItem,
  StudySectionItem,
  StudyTopicItem,
} from '@/types';

export type LocalSyncStatus = 'synced' | 'pending';
export type MediaUploadStatus =
  | 'synced'
  | 'pending_upload'
  | 'external_cached'
  | 'local_only';

export interface LocalReportRecord extends ReportItem {
  syncStatus: LocalSyncStatus;
  /** Last confirmed server updatedAt timestamp used for non-destructive conflict detection. */
  baseUpdatedAt: string | null;
}

export interface LocalFolderRecord extends FolderItem {
  syncStatus: LocalSyncStatus;
  baseUpdatedAt: string | null;
}

export interface LocalInboxRecord extends InboxItem {
  syncStatus: LocalSyncStatus;
  baseUpdatedAt: string | null;
}

export interface LocalCourseRecord extends CourseItem {
  syncStatus: LocalSyncStatus;
  baseUpdatedAt: string | null;
}

export interface LocalCourseUnitRecord extends CourseUnitItem {
  syncStatus: LocalSyncStatus;
  baseUpdatedAt: string | null;
}

export interface LocalLessonRecord extends LessonItem {
  syncStatus: LocalSyncStatus;
  baseUpdatedAt: string | null;
}

export interface LocalStudyTopicRecord extends StudyTopicItem {
  syncStatus: LocalSyncStatus;
  baseUpdatedAt: string | null;
}

export interface LocalStudySectionRecord extends StudySectionItem {
  syncStatus: LocalSyncStatus;
  baseUpdatedAt: string | null;
}

export interface MediaBlobRecord {
  attachmentId: string;
  userId: string;
  reportClientId: string;
  r2Key?: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  cachedAt: string;
  uploadStatus: MediaUploadStatus;
}

export interface AudioSegmentRecord {
  /** Compound deterministic key: `${reportClientId}::${nodeId}` */
  key: string;
  userId: string;
  reportClientId: string;
  nodeId: string;
  blockIndex: number;
  contentHash: string;
  voiceId: string;
  blob: Blob;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  createdAt: string;
}

export interface ReportAudioFileRecord {
  id: string;
  userId: string;
  reportClientId: string;
  title: string;
  blob: Blob;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  r2Key?: string;
  uploadStatus: MediaUploadStatus;
  createdAt: string;
}

export interface SyncQueueItem {
  id?: number;
  userId: string;
  entityType:
    | 'report'
    | 'folder'
    | 'inbox'
    | 'course'
    | 'courseUnit'
    | 'lesson'
    | 'studyTopic'
    | 'studySection';
  clientId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
  lastError: string | null;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export class ResearchOfflineDB extends Dexie {
  reports!: Table<LocalReportRecord, string>;
  folders!: Table<LocalFolderRecord, string>;
  inboxItems!: Table<LocalInboxRecord, string>;
  courses!: Table<LocalCourseRecord, string>;
  courseUnits!: Table<LocalCourseUnitRecord, string>;
  lessons!: Table<LocalLessonRecord, string>;
  studyTopics!: Table<LocalStudyTopicRecord, string>;
  studySections!: Table<LocalStudySectionRecord, string>;
  syncQueue!: Table<SyncQueueItem, number>;
  meta!: Table<MetaRecord, string>;
  mediaBlobs!: Table<MediaBlobRecord, string>;
  audioSegments!: Table<AudioSegmentRecord, string>;
  reportAudioFiles!: Table<ReportAudioFileRecord, string>;

  constructor() {
    super('ResearchOfflineDB');
    this.version(1).stores({
      reports:
        'clientId, userId, folderId, status, updatedAt, isDeleted, syncStatus',
      folders: 'clientId, userId, updatedAt, isDeleted, syncStatus',
      syncQueue: '++id, userId, entityType, clientId, operation, createdAt',
      meta: 'key',
    });

    this.version(2).stores({
      reports:
        'clientId, userId, folderId, status, updatedAt, isDeleted, syncStatus',
      folders: 'clientId, userId, updatedAt, isDeleted, syncStatus',
      syncQueue: '++id, userId, entityType, clientId, operation, createdAt',
      meta: 'key',
      mediaBlobs: 'attachmentId, userId, reportClientId, uploadStatus, cachedAt',
    });

    this.version(3).stores({
      reports:
        'clientId, userId, folderId, status, updatedAt, isDeleted, syncStatus',
      folders: 'clientId, userId, updatedAt, isDeleted, syncStatus',
      syncQueue: '++id, userId, entityType, clientId, operation, createdAt',
      meta: 'key',
      mediaBlobs: 'attachmentId, userId, reportClientId, uploadStatus, cachedAt',
      audioSegments:
        'key, [userId+reportClientId], userId, reportClientId, nodeId, blockIndex, createdAt',
      reportAudioFiles:
        'id, [userId+reportClientId], userId, reportClientId, uploadStatus, createdAt',
    });

    this.version(4).stores({
      reports:
        'clientId, userId, folderId, status, updatedAt, isDeleted, syncStatus',
      folders: 'clientId, userId, updatedAt, isDeleted, syncStatus',
      inboxItems: 'clientId, userId, status, updatedAt, isDeleted, syncStatus',
      syncQueue: '++id, userId, entityType, clientId, operation, createdAt',
      meta: 'key',
      mediaBlobs: 'attachmentId, userId, reportClientId, uploadStatus, cachedAt',
      audioSegments:
        'key, [userId+reportClientId], userId, reportClientId, nodeId, blockIndex, createdAt',
      reportAudioFiles:
        'id, [userId+reportClientId], userId, reportClientId, uploadStatus, createdAt',
    });

    this.version(5).stores({
      reports:
        'clientId, userId, folderId, status, updatedAt, isDeleted, syncStatus',
      folders: 'clientId, userId, updatedAt, isDeleted, syncStatus',
      inboxItems: 'clientId, userId, status, updatedAt, isDeleted, syncStatus',
      courses: 'clientId, userId, category, updatedAt, isDeleted, syncStatus',
      courseUnits:
        'clientId, userId, courseClientId, orderIndex, updatedAt, isDeleted, syncStatus',
      lessons:
        'clientId, userId, courseClientId, unitClientId, orderIndex, studyStatus, updatedAt, isDeleted, syncStatus',
      syncQueue: '++id, userId, entityType, clientId, operation, createdAt',
      meta: 'key',
      mediaBlobs: 'attachmentId, userId, reportClientId, uploadStatus, cachedAt',
      audioSegments:
        'key, [userId+reportClientId], userId, reportClientId, nodeId, blockIndex, createdAt',
      reportAudioFiles:
        'id, [userId+reportClientId], userId, reportClientId, uploadStatus, createdAt',
    });

    this.version(6).stores({
      reports:
        'clientId, userId, folderId, status, updatedAt, isDeleted, syncStatus',
      folders: 'clientId, userId, updatedAt, isDeleted, syncStatus',
      inboxItems: 'clientId, userId, status, updatedAt, isDeleted, syncStatus',
      courses: 'clientId, userId, category, updatedAt, isDeleted, syncStatus',
      courseUnits:
        'clientId, userId, courseClientId, orderIndex, updatedAt, isDeleted, syncStatus',
      lessons:
        'clientId, userId, courseClientId, unitClientId, orderIndex, studyStatus, updatedAt, isDeleted, syncStatus',
      studyTopics:
        'clientId, userId, category, updatedAt, isDeleted, syncStatus',
      studySections:
        'clientId, userId, topicClientId, orderIndex, status, updatedAt, isDeleted, syncStatus',
      syncQueue: '++id, userId, entityType, clientId, operation, createdAt',
      meta: 'key',
      mediaBlobs: 'attachmentId, userId, reportClientId, uploadStatus, cachedAt',
      audioSegments:
        'key, [userId+reportClientId], userId, reportClientId, nodeId, blockIndex, createdAt',
      reportAudioFiles:
        'id, [userId+reportClientId], userId, reportClientId, uploadStatus, createdAt',
    });
  }
}

let dbInstance: ResearchOfflineDB | null = null;

/**
 * Returns the browser IndexedDB Dexie singleton safely (never instantiates during SSR).
 */
export function getOfflineDb(): ResearchOfflineDB {
  if (typeof window === 'undefined') {
    throw new Error('IndexedDB is only available in the browser.');
  }
  if (!dbInstance) {
    dbInstance = new ResearchOfflineDB();
  }
  return dbInstance;
}

export const META_KEYS = {
  CACHED_USER: 'cachedUser',
  lastSyncedAtForUser: (userId: string) => `lastSyncedAt:${userId}`,
} as const;

export async function getCachedUserMeta(): Promise<AuthUser | null> {
  if (typeof window === 'undefined') return null;
  try {
    const record = await getOfflineDb().meta.get(META_KEYS.CACHED_USER);
    const val = record?.value as AuthUser | undefined;
    if (
      val &&
      typeof val.id === 'string' &&
      (typeof val.username === 'string' || typeof val.email === 'string')
    ) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export async function setCachedUserMeta(user: AuthUser | null): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = getOfflineDb();
  if (user) {
    await db.meta.put({ key: META_KEYS.CACHED_USER, value: user });
  } else {
    await db.meta.delete(META_KEYS.CACHED_USER);
  }
}

export async function getLastSyncedAtMeta(
  userId: string
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const record = await getOfflineDb().meta.get(
      META_KEYS.lastSyncedAtForUser(userId)
    );
    return typeof record?.value === 'string' ? record.value : null;
  } catch {
    return null;
  }
}
