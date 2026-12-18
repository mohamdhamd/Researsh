'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { extractPlainTextFromLessonDoc } from '@/lib/courses/extract-formulas';
import {
  getOfflineDb,
  type LocalStudySectionRecord,
  type LocalStudyTopicRecord,
} from '@/lib/offline/db';
import { enqueueOrCoalesce } from '@/lib/offline/repository';
import { scheduleDebouncedSync } from '@/lib/offline/sync-engine';
import type {
  ReportNoteItem,
  ReportReferenceItem,
  StudyCheckQuestionItem,
  StudySectionItem,
  StudySectionStatus,
  StudyTopicItem,
} from '@/types';

function makeLocalId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `st-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function hydrateStudyTopicsWorkspaceIntoDexie(
  userId: string,
  topics: StudyTopicItem[],
  sections: StudySectionItem[]
): Promise<void> {
  if (typeof window === 'undefined' || !userId) return;
  if (topics.length === 0 && sections.length === 0) return;

  const db = getOfflineDb();
  await db.transaction(
    'rw',
    [db.studyTopics, db.studySections, db.syncQueue],
    async () => {
      const queued = await db.syncQueue
        .where('userId')
        .equals(userId)
        .toArray();
      const pendingTopics = new Set(
        queued.filter((q) => q.entityType === 'studyTopic').map((q) => q.clientId)
      );
      const pendingSections = new Set(
        queued
          .filter((q) => q.entityType === 'studySection')
          .map((q) => q.clientId)
      );

      const safeTopics: LocalStudyTopicRecord[] = topics
        .filter((t) => !pendingTopics.has(t.clientId))
        .map((t) => ({
          ...t,
          syncStatus: 'synced',
          baseUpdatedAt: t.updatedAt,
        }));
      if (safeTopics.length > 0) {
        await db.studyTopics.bulkPut(safeTopics);
      }

      const safeSections: LocalStudySectionRecord[] = sections
        .filter((s) => !pendingSections.has(s.clientId))
        .map((s) => ({
          ...s,
          keyTakeaways: s.keyTakeaways ?? [],
          quickCheck: s.quickCheck ?? [],
          notes: s.notes ?? [],
          references: s.references ?? [],
          syncStatus: 'synced',
          baseUpdatedAt: s.updatedAt,
        }));
      if (safeSections.length > 0) {
        await db.studySections.bulkPut(safeSections);
      }
    }
  );
}

export function useLiveUserStudyTopicsWorkspace(
  userId: string | undefined,
  initialTopics: StudyTopicItem[] = [],
  initialSections: StudySectionItem[] = []
): {
  topics: StudyTopicItem[];
  sections: StudySectionItem[];
} {
  const data = useLiveQuery(async () => {
    if (!userId) return null;
    const db = getOfflineDb();
    const [tRows, sRows] = await Promise.all([
      db.studyTopics
        .where('userId')
        .equals(userId)
        .filter((t) => !t.isDeleted)
        .toArray(),
      db.studySections
        .where('userId')
        .equals(userId)
        .filter((s) => !s.isDeleted)
        .toArray(),
    ]);

    tRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    sRows.sort(
      (a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt)
    );
    return { topics: tRows, sections: sRows };
  }, [userId]);

  return data ?? { topics: initialTopics, sections: initialSections };
}

export function useLiveSingleStudyTopicBundle(
  userId: string | undefined,
  topicId: string,
  fallback?: {
    topic: StudyTopicItem | null;
    sections: StudySectionItem[];
  }
): {
  topic: StudyTopicItem | null | undefined;
  sections: StudySectionItem[];
} {
  const live = useLiveQuery(async () => {
    if (!userId || !topicId) return null;
    const db = getOfflineDb();
    const topic = await db.studyTopics
      .where('userId')
      .equals(userId)
      .filter(
        (t) => !t.isDeleted && (t.clientId === topicId || t._id === topicId)
      )
      .first();

    if (!topic) {
      return {
        topic: null as StudyTopicItem | null,
        sections: [] as StudySectionItem[],
      };
    }

    const sections = await db.studySections
      .where('userId')
      .equals(userId)
      .filter((s) => !s.isDeleted && s.topicClientId === topic.clientId)
      .toArray();
    sections.sort(
      (a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt)
    );
    return { topic, sections };
  }, [userId, topicId]);

  if (live === undefined) {
    return {
      topic: fallback?.topic ?? undefined,
      sections: fallback?.sections ?? [],
    };
  }
  if (live === null) {
    return {
      topic: fallback?.topic ?? null,
      sections: fallback?.sections ?? [],
    };
  }
  return live;
}

export async function createStudyTopicLocalFirst(params: {
  userId: string;
  title: string;
  description?: string;
  category?: string;
  accentColor?: string;
  tags?: string[];
  sourceAi?: string;
}): Promise<LocalStudyTopicRecord> {
  const db = getOfflineDb();
  const clientId = makeLocalId();
  const now = new Date().toISOString();
  const uniqueTags = Array.from(
    new Set((params.tags ?? []).map((t) => t.trim()).filter(Boolean))
  );

  const record: LocalStudyTopicRecord = {
    _id: clientId,
    clientId,
    userId: params.userId,
    title: params.title.trim(),
    description: (params.description ?? '').trim(),
    category: (params.category ?? 'عام').trim(),
    accentColor: params.accentColor ?? '#0F766E',
    tags: uniqueTags,
    sourceAi: (params.sourceAi ?? 'Gemini').trim(),
    isArchived: false,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt: null,
  };

  await db.studyTopics.put(record);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'studyTopic',
    clientId,
    operation: 'upsert',
    payload: {
      title: record.title,
      description: record.description,
      category: record.category,
      accentColor: record.accentColor,
      tags: record.tags,
      sourceAi: record.sourceAi,
      isArchived: false,
      isDeleted: false,
    },
  });
  scheduleDebouncedSync(params.userId);
  return record;
}

export async function patchStudyTopicLocalFirst(params: {
  userId: string;
  clientId: string;
  patch: Partial<{
    title: string;
    description: string;
    category: string;
    accentColor: string;
    tags: string[];
    sourceAi: string;
    isArchived: boolean;
  }>;
}): Promise<LocalStudyTopicRecord | null> {
  const db = getOfflineDb();
  const existing = await db.studyTopics.get(params.clientId);
  if (!existing || existing.userId !== params.userId || existing.isDeleted) {
    return null;
  }

  const now = new Date().toISOString();
  const updated: LocalStudyTopicRecord = {
    ...existing,
    ...(params.patch.title !== undefined
      ? { title: params.patch.title.trim() }
      : {}),
    ...(params.patch.description !== undefined
      ? { description: params.patch.description.trim() }
      : {}),
    ...(params.patch.category !== undefined
      ? { category: params.patch.category.trim() }
      : {}),
    ...(params.patch.accentColor !== undefined
      ? { accentColor: params.patch.accentColor }
      : {}),
    ...(params.patch.tags !== undefined
      ? {
          tags: Array.from(
            new Set(params.patch.tags.map((t) => t.trim()).filter(Boolean))
          ),
        }
      : {}),
    ...(params.patch.sourceAi !== undefined
      ? { sourceAi: params.patch.sourceAi.trim() }
      : {}),
    ...(params.patch.isArchived !== undefined
      ? { isArchived: params.patch.isArchived }
      : {}),
    updatedAt: now,
    syncStatus: 'pending',
  };

  await db.studyTopics.put(updated);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'studyTopic',
    clientId: updated.clientId,
    operation: 'upsert',
    payload: {
      title: updated.title,
      description: updated.description,
      category: updated.category,
      accentColor: updated.accentColor,
      tags: updated.tags,
      sourceAi: updated.sourceAi,
      ...(typeof updated.isArchived === 'boolean'
        ? { isArchived: updated.isArchived }
        : {}),
      isDeleted: false,
    },
  });
  scheduleDebouncedSync(params.userId);
  return updated;
}

export async function softDeleteStudyTopicLocalFirst(params: {
  userId: string;
  clientId: string;
}): Promise<void> {
  const db = getOfflineDb();
  const existing = await db.studyTopics.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return;

  const now = new Date().toISOString();
  await db.studyTopics.put({
    ...existing,
    isDeleted: true,
    updatedAt: now,
    syncStatus: 'pending',
  });

  const sections = await db.studySections
    .where('userId')
    .equals(params.userId)
    .filter((s) => s.topicClientId === params.clientId && !s.isDeleted)
    .toArray();
  for (const sec of sections) {
    await db.studySections.put({
      ...sec,
      isDeleted: true,
      version: sec.version + 1,
      updatedAt: now,
      syncStatus: 'pending',
    });
  }

  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'studyTopic',
    clientId: params.clientId,
    operation: 'delete',
    payload: { isDeleted: true },
  });
  scheduleDebouncedSync(params.userId);
}

export async function createStudySectionLocalFirst(params: {
  userId: string;
  topicClientId: string;
  title: string;
  tldr?: string;
  orderIndex?: number;
  status?: StudySectionStatus;
  contentJson?: unknown;
  plainText?: string;
  keyTakeaways?: string[];
  quickCheck?: StudyCheckQuestionItem[];
  notes?: ReportNoteItem[];
  references?: ReportReferenceItem[];
}): Promise<LocalStudySectionRecord> {
  const db = getOfflineDb();
  const clientId = makeLocalId();
  const now = new Date().toISOString();

  const existingCount = await db.studySections
    .where('userId')
    .equals(params.userId)
    .filter((s) => !s.isDeleted && s.topicClientId === params.topicClientId)
    .count();

  const contentJson = params.contentJson ?? {
    type: 'doc',
    content: [{ type: 'paragraph', attrs: { dir: 'auto' } }],
  };
  const plainText =
    params.plainText ?? extractPlainTextFromLessonDoc(contentJson);

  const record: LocalStudySectionRecord = {
    _id: clientId,
    clientId,
    userId: params.userId,
    topicClientId: params.topicClientId,
    title: params.title.trim(),
    tldr: (params.tldr ?? '').trim(),
    orderIndex: params.orderIndex ?? existingCount,
    status: params.status ?? 'not_started',
    contentJson,
    plainText,
    keyTakeaways: params.keyTakeaways ?? [],
    quickCheck: params.quickCheck ?? [],
    notes: params.notes ?? [],
    references: params.references ?? [],
    version: 1,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt: null,
  };

  await db.studySections.put(record);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'studySection',
    clientId,
    operation: 'upsert',
    payload: {
      topicClientId: record.topicClientId,
      title: record.title,
      tldr: record.tldr,
      orderIndex: record.orderIndex,
      status: record.status,
      contentJson: record.contentJson,
      plainText: record.plainText,
      keyTakeaways: record.keyTakeaways,
      quickCheck: record.quickCheck,
      notes: record.notes,
      references: record.references,
      isDeleted: false,
    },
  });
  scheduleDebouncedSync(params.userId);
  return record;
}

export async function patchStudySectionLocalFirst(params: {
  userId: string;
  clientId: string;
  patch: Partial<{
    title: string;
    tldr: string;
    orderIndex: number;
    status: StudySectionStatus;
    contentJson: unknown;
    plainText: string;
    keyTakeaways: string[];
    quickCheck: StudyCheckQuestionItem[];
    notes: ReportNoteItem[];
    references: ReportReferenceItem[];
  }>;
}): Promise<LocalStudySectionRecord | null> {
  const db = getOfflineDb();
  const existing = await db.studySections.get(params.clientId);
  if (!existing || existing.userId !== params.userId || existing.isDeleted) {
    return null;
  }

  const now = new Date().toISOString();
  const nextContent =
    params.patch.contentJson !== undefined
      ? params.patch.contentJson
      : existing.contentJson;
  const nextPlainText =
    params.patch.plainText !== undefined
      ? params.patch.plainText
      : params.patch.contentJson !== undefined
      ? extractPlainTextFromLessonDoc(nextContent)
      : existing.plainText;

  const updated: LocalStudySectionRecord = {
    ...existing,
    ...(params.patch.title !== undefined
      ? { title: params.patch.title.trim() }
      : {}),
    ...(params.patch.tldr !== undefined
      ? { tldr: params.patch.tldr.trim() }
      : {}),
    ...(params.patch.orderIndex !== undefined
      ? { orderIndex: params.patch.orderIndex }
      : {}),
    ...(params.patch.status !== undefined
      ? { status: params.patch.status }
      : {}),
    contentJson: nextContent,
    plainText: nextPlainText,
    ...(params.patch.keyTakeaways !== undefined
      ? { keyTakeaways: params.patch.keyTakeaways }
      : {}),
    ...(params.patch.quickCheck !== undefined
      ? { quickCheck: params.patch.quickCheck }
      : {}),
    ...(params.patch.notes !== undefined ? { notes: params.patch.notes } : {}),
    ...(params.patch.references !== undefined
      ? { references: params.patch.references }
      : {}),
    version: existing.version + 1,
    updatedAt: now,
    syncStatus: 'pending',
  };

  await db.studySections.put(updated);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'studySection',
    clientId: updated.clientId,
    operation: 'upsert',
    payload: {
      topicClientId: updated.topicClientId,
      title: updated.title,
      tldr: updated.tldr,
      orderIndex: updated.orderIndex,
      status: updated.status,
      contentJson: updated.contentJson,
      plainText: updated.plainText,
      keyTakeaways: updated.keyTakeaways,
      quickCheck: updated.quickCheck,
      notes: updated.notes,
      references: updated.references,
      isDeleted: false,
    },
  });
  scheduleDebouncedSync(params.userId);
  return updated;
}

export async function softDeleteStudySectionLocalFirst(params: {
  userId: string;
  clientId: string;
}): Promise<void> {
  const db = getOfflineDb();
  const existing = await db.studySections.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return;

  const now = new Date().toISOString();
  await db.studySections.put({
    ...existing,
    isDeleted: true,
    version: existing.version + 1,
    updatedAt: now,
    syncStatus: 'pending',
  });

  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'studySection',
    clientId: params.clientId,
    operation: 'delete',
    payload: { isDeleted: true },
  });
  scheduleDebouncedSync(params.userId);
}
