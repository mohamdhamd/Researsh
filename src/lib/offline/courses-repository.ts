'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import {
  extractFormulasFromTipTapDoc,
  extractPlainTextFromLessonDoc,
} from '@/lib/courses/extract-formulas';
import {
  getOfflineDb,
  type LocalCourseRecord,
  type LocalCourseUnitRecord,
  type LocalLessonRecord,
} from '@/lib/offline/db';
import { enqueueOrCoalesce } from '@/lib/offline/repository';
import { scheduleDebouncedSync } from '@/lib/offline/sync-engine';
import type {
  CourseItem,
  CourseLevel,
  CourseUnitItem,
  ExtractedFormulaItem,
  LessonItem,
  LessonQuizItem,
  LessonStudyStatus,
  ReportNoteItem,
  ReportReferenceItem,
  TeachingPrepItem,
} from '@/types';

function createLocalUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `crs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Seeds Dexie cleanly with SSR Courses, Units & Lessons without clobbering queued local mutations.
 */
export async function hydrateCoursesWorkspaceIntoDexie(
  userId: string,
  courses: CourseItem[],
  units: CourseUnitItem[],
  lessons: LessonItem[]
): Promise<void> {
  if (typeof window === 'undefined' || !userId) return;
  if (courses.length === 0 && units.length === 0 && lessons.length === 0) {
    return;
  }

  const db = getOfflineDb();
  await db.transaction(
    'rw',
    [db.courses, db.courseUnits, db.lessons, db.syncQueue],
    async () => {
      const queued = await db.syncQueue
        .where('userId')
        .equals(userId)
        .toArray();
      const pendingCourses = new Set(
        queued.filter((q) => q.entityType === 'course').map((q) => q.clientId)
      );
      const pendingUnits = new Set(
        queued
          .filter((q) => q.entityType === 'courseUnit')
          .map((q) => q.clientId)
      );
      const pendingLessons = new Set(
        queued.filter((q) => q.entityType === 'lesson').map((q) => q.clientId)
      );

      const safeCourses: LocalCourseRecord[] = courses
        .filter((c) => !pendingCourses.has(c.clientId))
        .map((c) => ({
          ...c,
          syncStatus: 'synced',
          baseUpdatedAt: c.updatedAt,
        }));
      if (safeCourses.length > 0) {
        await db.courses.bulkPut(safeCourses);
      }

      const safeUnits: LocalCourseUnitRecord[] = units
        .filter((u) => !pendingUnits.has(u.clientId))
        .map((u) => ({
          ...u,
          syncStatus: 'synced',
          baseUpdatedAt: u.updatedAt,
        }));
      if (safeUnits.length > 0) {
        await db.courseUnits.bulkPut(safeUnits);
      }

      const safeLessons: LocalLessonRecord[] = lessons
        .filter((l) => !pendingLessons.has(l.clientId))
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
      if (safeLessons.length > 0) {
        await db.lessons.bulkPut(safeLessons);
      }
    }
  );
}

export function useLiveUserCoursesWorkspace(
  userId: string | undefined,
  initialCourses: CourseItem[] = [],
  initialUnits: CourseUnitItem[] = [],
  initialLessons: LessonItem[] = []
): {
  courses: CourseItem[];
  units: CourseUnitItem[];
  lessons: LessonItem[];
} {
  const data = useLiveQuery(async () => {
    if (!userId) return null;
    const db = getOfflineDb();
    const [cRows, uRows, lRows] = await Promise.all([
      db.courses
        .where('userId')
        .equals(userId)
        .filter((c) => !c.isDeleted)
        .toArray(),
      db.courseUnits
        .where('userId')
        .equals(userId)
        .filter((u) => !u.isDeleted)
        .toArray(),
      db.lessons
        .where('userId')
        .equals(userId)
        .filter((l) => !l.isDeleted)
        .toArray(),
    ]);

    cRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    uRows.sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt));
    lRows.sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt));

    return { courses: cRows, units: uRows, lessons: lRows };
  }, [userId]);

  return (
    data ?? {
      courses: initialCourses,
      units: initialUnits,
      lessons: initialLessons,
    }
  );
}

export function useLiveSingleCourseBundle(
  userId: string | undefined,
  courseId: string,
  fallback?: {
    course: CourseItem | null;
    units: CourseUnitItem[];
    lessons: LessonItem[];
  }
): {
  course: CourseItem | null | undefined;
  units: CourseUnitItem[];
  lessons: LessonItem[];
} {
  const live = useLiveQuery(async () => {
    if (!userId || !courseId) return null;
    const db = getOfflineDb();
    const course = await db.courses
      .where('userId')
      .equals(userId)
      .filter(
        (c) => !c.isDeleted && (c.clientId === courseId || c._id === courseId)
      )
      .first();

    if (!course) {
      return {
        course: null as CourseItem | null,
        units: [] as CourseUnitItem[],
        lessons: [] as LessonItem[],
      };
    }

    const [units, lessons] = await Promise.all([
      db.courseUnits
        .where('userId')
        .equals(userId)
        .filter((u) => !u.isDeleted && u.courseClientId === course.clientId)
        .toArray(),
      db.lessons
        .where('userId')
        .equals(userId)
        .filter((l) => !l.isDeleted && l.courseClientId === course.clientId)
        .toArray(),
    ]);

    units.sort(
      (a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt)
    );
    lessons.sort(
      (a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt)
    );

    return { course, units, lessons };
  }, [userId, courseId]);

  if (live === undefined) {
    return {
      course: fallback?.course ?? undefined,
      units: fallback?.units ?? [],
      lessons: fallback?.lessons ?? [],
    };
  }

  return (
    live ?? {
      course: fallback?.course ?? null,
      units: fallback?.units ?? [],
      lessons: fallback?.lessons ?? [],
    }
  );
}

export function useLiveLastStudiedLesson(userId: string | undefined): {
  course: CourseItem;
  lesson: LessonItem;
} | null {
  const result = useLiveQuery(async () => {
    if (!userId) return null;
    const db = getOfflineDb();
    const lessons = await db.lessons
      .where('userId')
      .equals(userId)
      .filter((l) => !l.isDeleted && l.studyStatus === 'studying')
      .toArray();
    if (lessons.length === 0) return null;

    lessons.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const latest = lessons[0];
    const course = await db.courses
      .where('userId')
      .equals(userId)
      .filter(
        (c) =>
          !c.isDeleted &&
          c.isArchived !== true &&
          c.clientId === latest.courseClientId
      )
      .first();

    if (!course) return null;
    return { course, lesson: latest };
  }, [userId]);

  return result ?? null;
}

// ==========================================
// LOCAL-FIRST COURSE / UNIT / LESSON MUTATIONS
// ==========================================

export async function createCourseLocalFirst(params: {
  userId: string;
  title: string;
  description?: string;
  category?: string;
  level?: CourseLevel;
  accentColor?: string;
  tags?: string[];
  youtubeTarget?: boolean;
}): Promise<LocalCourseRecord> {
  const db = getOfflineDb();
  const clientId = createLocalUuid();
  const now = new Date().toISOString();
  const uniqueTags = Array.from(
    new Set((params.tags ?? []).map((t) => t.trim()).filter(Boolean))
  );

  const record: LocalCourseRecord = {
    _id: clientId,
    clientId,
    userId: params.userId,
    title: params.title.trim(),
    description: (params.description ?? '').trim(),
    category: (params.category ?? 'محاسبة مالية').trim(),
    level: params.level ?? 'beginner',
    accentColor: params.accentColor ?? '#0F766E',
    tags: uniqueTags,
    youtubeTarget: params.youtubeTarget ?? true,
    isArchived: false,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt: null,
  };

  await db.courses.put(record);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'course',
    clientId,
    operation: 'upsert',
    payload: {
      title: record.title,
      description: record.description,
      category: record.category,
      level: record.level,
      accentColor: record.accentColor,
      tags: record.tags,
      youtubeTarget: record.youtubeTarget,
      isArchived: false,
      isDeleted: false,
    },
  });

  scheduleDebouncedSync(params.userId);
  return record;
}

export async function patchCourseLocalFirst(params: {
  userId: string;
  clientId: string;
  patch: Partial<{
    title: string;
    description: string;
    category: string;
    level: CourseLevel;
    accentColor: string;
    tags: string[];
    youtubeTarget: boolean;
    isArchived: boolean;
  }>;
}): Promise<LocalCourseRecord | null> {
  const db = getOfflineDb();
  const existing = await db.courses.get(params.clientId);
  if (!existing || existing.userId !== params.userId || existing.isDeleted) {
    return null;
  }

  const now = new Date().toISOString();
  const updated: LocalCourseRecord = {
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
    ...(params.patch.level !== undefined ? { level: params.patch.level } : {}),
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
    ...(params.patch.youtubeTarget !== undefined
      ? { youtubeTarget: params.patch.youtubeTarget }
      : {}),
    ...(params.patch.isArchived !== undefined
      ? { isArchived: params.patch.isArchived }
      : {}),
    updatedAt: now,
    syncStatus: 'pending',
  };

  await db.courses.put(updated);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'course',
    clientId: params.clientId,
    operation: 'upsert',
    payload: {
      title: updated.title,
      description: updated.description,
      category: updated.category,
      level: updated.level,
      accentColor: updated.accentColor,
      tags: updated.tags,
      youtubeTarget: updated.youtubeTarget,
      ...(typeof updated.isArchived === 'boolean'
        ? { isArchived: updated.isArchived }
        : {}),
      isDeleted: false,
    },
  });

  scheduleDebouncedSync(params.userId);
  return updated;
}

export async function softDeleteCourseLocalFirst(params: {
  userId: string;
  clientId: string;
}): Promise<void> {
  const db = getOfflineDb();
  const existing = await db.courses.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return;

  const now = new Date().toISOString();
  await db.courses.put({
    ...existing,
    isDeleted: true,
    updatedAt: now,
    syncStatus: 'pending',
  });

  const [units, lessons] = await Promise.all([
    db.courseUnits
      .where('userId')
      .equals(params.userId)
      .filter((u) => !u.isDeleted && u.courseClientId === params.clientId)
      .toArray(),
    db.lessons
      .where('userId')
      .equals(params.userId)
      .filter((l) => !l.isDeleted && l.courseClientId === params.clientId)
      .toArray(),
  ]);

  for (const u of units) {
    await db.courseUnits.put({
      ...u,
      isDeleted: true,
      updatedAt: now,
      syncStatus: 'pending',
    });
  }
  for (const l of lessons) {
    await db.lessons.put({
      ...l,
      isDeleted: true,
      version: l.version + 1,
      updatedAt: now,
      syncStatus: 'pending',
    });
  }

  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'course',
    clientId: params.clientId,
    operation: 'delete',
    payload: { isDeleted: true },
  });

  scheduleDebouncedSync(params.userId);
}

export async function createCourseUnitLocalFirst(params: {
  userId: string;
  courseClientId: string;
  title: string;
  description?: string;
  orderIndex?: number;
}): Promise<LocalCourseUnitRecord> {
  const db = getOfflineDb();
  const clientId = createLocalUuid();
  const now = new Date().toISOString();
  const existingUnits = await db.courseUnits
    .where('userId')
    .equals(params.userId)
    .filter((u) => !u.isDeleted && u.courseClientId === params.courseClientId)
    .count();

  const record: LocalCourseUnitRecord = {
    _id: clientId,
    clientId,
    userId: params.userId,
    courseClientId: params.courseClientId,
    title: params.title.trim(),
    description: (params.description ?? '').trim(),
    orderIndex: params.orderIndex ?? existingUnits,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt: null,
  };

  await db.courseUnits.put(record);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'courseUnit',
    clientId,
    operation: 'upsert',
    payload: {
      courseClientId: record.courseClientId,
      title: record.title,
      description: record.description,
      orderIndex: record.orderIndex,
      isDeleted: false,
    },
  });

  scheduleDebouncedSync(params.userId);
  return record;
}

export async function patchCourseUnitLocalFirst(params: {
  userId: string;
  clientId: string;
  patch: Partial<{ title: string; description: string; orderIndex: number }>;
}): Promise<LocalCourseUnitRecord | null> {
  const db = getOfflineDb();
  const existing = await db.courseUnits.get(params.clientId);
  if (!existing || existing.userId !== params.userId || existing.isDeleted) {
    return null;
  }

  const now = new Date().toISOString();
  const updated: LocalCourseUnitRecord = {
    ...existing,
    ...(params.patch.title !== undefined
      ? { title: params.patch.title.trim() }
      : {}),
    ...(params.patch.description !== undefined
      ? { description: params.patch.description.trim() }
      : {}),
    ...(params.patch.orderIndex !== undefined
      ? { orderIndex: params.patch.orderIndex }
      : {}),
    updatedAt: now,
    syncStatus: 'pending',
  };

  await db.courseUnits.put(updated);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'courseUnit',
    clientId: params.clientId,
    operation: 'upsert',
    payload: {
      courseClientId: updated.courseClientId,
      title: updated.title,
      description: updated.description,
      orderIndex: updated.orderIndex,
      isDeleted: false,
    },
  });

  scheduleDebouncedSync(params.userId);
  return updated;
}

export async function softDeleteCourseUnitLocalFirst(params: {
  userId: string;
  clientId: string;
}): Promise<void> {
  const db = getOfflineDb();
  const existing = await db.courseUnits.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return;

  const now = new Date().toISOString();
  await db.courseUnits.put({
    ...existing,
    isDeleted: true,
    updatedAt: now,
    syncStatus: 'pending',
  });

  const childLessons = await db.lessons
    .where('userId')
    .equals(params.userId)
    .filter((l) => !l.isDeleted && l.unitClientId === params.clientId)
    .toArray();
  for (const l of childLessons) {
    await db.lessons.put({
      ...l,
      isDeleted: true,
      version: l.version + 1,
      updatedAt: now,
      syncStatus: 'pending',
    });
  }

  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'courseUnit',
    clientId: params.clientId,
    operation: 'delete',
    payload: { isDeleted: true },
  });

  scheduleDebouncedSync(params.userId);
}

export async function createLessonLocalFirst(params: {
  userId: string;
  courseClientId: string;
  unitClientId: string;
  title: string;
  summary?: string;
  orderIndex?: number;
  studyStatus?: LessonStudyStatus;
  contentJson?: unknown;
  plainText?: string;
  quiz?: LessonQuizItem[];
  teachingPrep?: TeachingPrepItem;
  references?: ReportReferenceItem[];
  notes?: ReportNoteItem[];
  linkedReportClientIds?: string[];
}): Promise<LocalLessonRecord> {
  const db = getOfflineDb();
  const clientId = createLocalUuid();
  const now = new Date().toISOString();

  const existingInUnit = await db.lessons
    .where('userId')
    .equals(params.userId)
    .filter((l) => !l.isDeleted && l.unitClientId === params.unitClientId)
    .count();

  const defaultDoc = params.contentJson ?? {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        attrs: { dir: 'auto' },
      },
    ],
  };

  const extractedFormulas = extractFormulasFromTipTapDoc(defaultDoc);
  const plainText =
    params.plainText ?? extractPlainTextFromLessonDoc(defaultDoc);

  const record: LocalLessonRecord = {
    _id: clientId,
    clientId,
    userId: params.userId,
    courseClientId: params.courseClientId,
    unitClientId: params.unitClientId,
    title: params.title.trim(),
    summary: (params.summary ?? '').trim(),
    orderIndex: params.orderIndex ?? existingInUnit,
    studyStatus: params.studyStatus ?? 'not_started',
    contentJson: defaultDoc,
    plainText,
    extractedFormulas,
    quiz: params.quiz ?? [],
    teachingPrep: params.teachingPrep ?? {},
    references: params.references ?? [],
    notes: params.notes ?? [],
    linkedReportClientIds: params.linkedReportClientIds ?? [],
    version: 1,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt: null,
  };

  await db.lessons.put(record);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'lesson',
    clientId,
    operation: 'upsert',
    payload: {
      courseClientId: record.courseClientId,
      unitClientId: record.unitClientId,
      title: record.title,
      summary: record.summary,
      orderIndex: record.orderIndex,
      studyStatus: record.studyStatus,
      contentJson: record.contentJson,
      plainText: record.plainText,
      extractedFormulas: record.extractedFormulas,
      quiz: record.quiz,
      teachingPrep: record.teachingPrep,
      references: record.references,
      notes: record.notes,
      linkedReportClientIds: record.linkedReportClientIds,
      isDeleted: false,
      baseUpdatedAt: null,
    },
  });

  scheduleDebouncedSync(params.userId);
  return record;
}

export async function patchLessonLocalFirst(params: {
  userId: string;
  clientId: string;
  patch: Partial<{
    unitClientId: string;
    title: string;
    summary: string;
    orderIndex: number;
    studyStatus: LessonStudyStatus;
    contentJson: unknown;
    plainText: string;
    extractedFormulas: ExtractedFormulaItem[];
    quiz: LessonQuizItem[];
    teachingPrep: TeachingPrepItem;
    references: ReportReferenceItem[];
    notes: ReportNoteItem[];
    linkedReportClientIds: string[];
  }>;
}): Promise<LocalLessonRecord | null> {
  const db = getOfflineDb();
  const existing = await db.lessons.get(params.clientId);
  if (!existing || existing.userId !== params.userId || existing.isDeleted) {
    return null;
  }

  const now = new Date().toISOString();
  const baseUpdatedAt =
    existing.syncStatus === 'synced'
      ? existing.updatedAt
      : existing.baseUpdatedAt;

  const nextContent =
    params.patch.contentJson !== undefined
      ? params.patch.contentJson
      : existing.contentJson;

  const nextExtractedFormulas =
    params.patch.extractedFormulas !== undefined
      ? params.patch.extractedFormulas
      : params.patch.contentJson !== undefined
      ? extractFormulasFromTipTapDoc(params.patch.contentJson)
      : existing.extractedFormulas ?? [];

  const nextPlainText =
    params.patch.plainText !== undefined
      ? params.patch.plainText
      : params.patch.contentJson !== undefined
      ? extractPlainTextFromLessonDoc(params.patch.contentJson)
      : existing.plainText ?? '';

  const updated: LocalLessonRecord = {
    ...existing,
    ...(params.patch.unitClientId !== undefined
      ? { unitClientId: params.patch.unitClientId }
      : {}),
    ...(params.patch.title !== undefined
      ? { title: params.patch.title.trim() }
      : {}),
    ...(params.patch.summary !== undefined
      ? { summary: params.patch.summary }
      : {}),
    ...(params.patch.orderIndex !== undefined
      ? { orderIndex: params.patch.orderIndex }
      : {}),
    ...(params.patch.studyStatus !== undefined
      ? { studyStatus: params.patch.studyStatus }
      : {}),
    contentJson: nextContent,
    plainText: nextPlainText,
    extractedFormulas: nextExtractedFormulas,
    ...(params.patch.quiz !== undefined ? { quiz: params.patch.quiz } : {}),
    ...(params.patch.teachingPrep !== undefined
      ? { teachingPrep: params.patch.teachingPrep }
      : {}),
    ...(params.patch.references !== undefined
      ? { references: params.patch.references }
      : {}),
    ...(params.patch.notes !== undefined ? { notes: params.patch.notes } : {}),
    ...(params.patch.linkedReportClientIds !== undefined
      ? { linkedReportClientIds: params.patch.linkedReportClientIds }
      : {}),
    version: existing.version + 1,
    updatedAt: now,
    syncStatus: 'pending',
    baseUpdatedAt,
  };

  await db.lessons.put(updated);
  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'lesson',
    clientId: params.clientId,
    operation: 'upsert',
    payload: {
      courseClientId: updated.courseClientId,
      unitClientId: updated.unitClientId,
      title: updated.title,
      summary: updated.summary,
      orderIndex: updated.orderIndex,
      studyStatus: updated.studyStatus,
      contentJson: updated.contentJson,
      plainText: updated.plainText,
      extractedFormulas: updated.extractedFormulas,
      quiz: updated.quiz,
      teachingPrep: updated.teachingPrep,
      references: updated.references,
      notes: updated.notes,
      linkedReportClientIds: updated.linkedReportClientIds,
      isDeleted: false,
      baseUpdatedAt,
    },
  });

  scheduleDebouncedSync(params.userId);
  return updated;
}

export async function softDeleteLessonLocalFirst(params: {
  userId: string;
  clientId: string;
}): Promise<void> {
  const db = getOfflineDb();
  const existing = await db.lessons.get(params.clientId);
  if (!existing || existing.userId !== params.userId) return;

  const now = new Date().toISOString();
  await db.lessons.put({
    ...existing,
    isDeleted: true,
    version: existing.version + 1,
    updatedAt: now,
    syncStatus: 'pending',
  });

  await enqueueOrCoalesce({
    userId: params.userId,
    entityType: 'lesson',
    clientId: params.clientId,
    operation: 'delete',
    payload: { isDeleted: true },
  });

  scheduleDebouncedSync(params.userId);
}
