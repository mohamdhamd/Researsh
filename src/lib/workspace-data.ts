import mongoose from 'mongoose';
import { connectToDatabase, isDatabaseConfigured } from '@/lib/mongodb';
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
import { CourseModel } from '@/models/Course';
import { CourseUnitModel } from '@/models/CourseUnit';
import { FolderModel } from '@/models/Folder';
import { InboxItemModel } from '@/models/InboxItem';
import { LessonModel } from '@/models/Lesson';
import { ReportModel } from '@/models/Report';
import { StudySectionModel } from '@/models/StudySection';
import { StudyTopicModel } from '@/models/StudyTopic';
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

export interface WorkspaceSnapshot {
  folders: FolderItem[];
  reports: ReportItem[];
  inboxItems: InboxItem[];
  dbConfigured: boolean;
  dbError: string | null;
}

/**
 * Loads non-deleted folders, reports, and inbox items scoped to the authenticated user.
 */
export async function loadUserWorkspace(
  userId: string
): Promise<WorkspaceSnapshot> {
  if (!isDatabaseConfigured()) {
    return {
      folders: [],
      reports: [],
      inboxItems: [],
      dbConfigured: false,
      dbError: 'متغير البيئة MONGODB_URI غير مضبوط بعد.',
    };
  }

  if (!mongoose.isValidObjectId(userId)) {
    return {
      folders: [],
      reports: [],
      inboxItems: [],
      dbConfigured: true,
      dbError: 'معرف الحساب غير صالح.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const [folderDocs, reportDocs, inboxDocs] = await Promise.all([
      FolderModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ createdAt: 1 })
        .lean(),
      ReportModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ updatedAt: -1 })
        .lean(),
      InboxItemModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    return {
      folders: folderDocs.map((doc) => serializeFolder(doc)),
      reports: reportDocs.map((doc) => serializeReport(doc)),
      inboxItems: inboxDocs.map((doc) => serializeInboxItem(doc)),
      dbConfigured: true,
      dbError: null,
    };
  } catch (err) {
    console.error('[loadUserWorkspace]', err);
    return {
      folders: [],
      reports: [],
      inboxItems: [],
      dbConfigured: true,
      dbError: 'تعذر الاتصال بقاعدة البيانات حاليًا. حاول التحديث لاحقًا.',
    };
  }
}

/**
 * Loads a single non-deleted report owned by the authenticated user.
 */
export async function loadSingleReport(
  userId: string,
  reportId: string
): Promise<{
  report: ReportItem | null;
  folders: FolderItem[];
  dbError: string | null;
}> {
  if (!isDatabaseConfigured() || !mongoose.isValidObjectId(userId)) {
    return {
      report: null,
      folders: [],
      dbError: 'قاعدة البيانات غير متاحة حاليًا.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const idFilter = mongoose.isValidObjectId(reportId)
      ? { $or: [{ _id: new mongoose.Types.ObjectId(reportId) }, { clientId: reportId }] }
      : { clientId: reportId };

    const [reportDoc, folderDocs] = await Promise.all([
      ReportModel.findOne({
        userId: userObjectId,
        isDeleted: false,
        ...idFilter,
      }).lean(),
      FolderModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ createdAt: 1 })
        .lean(),
    ]);

    return {
      report: reportDoc ? serializeReport(reportDoc) : null,
      folders: folderDocs.map((doc) => serializeFolder(doc)),
      dbError: null,
    };
  } catch (err) {
    console.error('[loadSingleReport]', err);
    return {
      report: null,
      folders: [],
      dbError: 'تعذر تحميل التقرير من الخادم حاليًا.',
    };
  }
}

/**
 * Loads all non-deleted Courses, Units, and Lessons owned by the authenticated user.
 */
export async function loadUserCoursesWorkspace(userId: string): Promise<{
  courses: CourseItem[];
  units: CourseUnitItem[];
  lessons: LessonItem[];
  dbError: string | null;
}> {
  if (!isDatabaseConfigured() || !mongoose.isValidObjectId(userId)) {
    return {
      courses: [],
      units: [],
      lessons: [],
      dbError: 'قاعدة البيانات غير متاحة حاليًا.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const [courseDocs, unitDocs, lessonDocs] = await Promise.all([
      CourseModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ updatedAt: -1 })
        .lean(),
      CourseUnitModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ orderIndex: 1, createdAt: 1 })
        .lean(),
      LessonModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ orderIndex: 1, createdAt: 1 })
        .lean(),
    ]);

    return {
      courses: courseDocs.map((d) => serializeCourse(d)),
      units: unitDocs.map((u) => serializeCourseUnit(u)),
      lessons: lessonDocs.map((l) => serializeLesson(l)),
      dbError: null,
    };
  } catch (err) {
    console.error('[loadUserCoursesWorkspace]', err);
    return {
      courses: [],
      units: [],
      lessons: [],
      dbError: 'تعذر تحميل بيانات الكورسات من الخادم.',
    };
  }
}

/**
 * Loads a single Course, its Units & Lessons, plus user's Reports metadata for cross-linking.
 */
export async function loadSingleCourseData(
  userId: string,
  courseId: string
): Promise<{
  course: CourseItem | null;
  units: CourseUnitItem[];
  lessons: LessonItem[];
  reports: ReportItem[];
  dbError: string | null;
}> {
  if (!isDatabaseConfigured() || !mongoose.isValidObjectId(userId)) {
    return {
      course: null,
      units: [],
      lessons: [],
      reports: [],
      dbError: 'قاعدة البيانات غير متاحة حاليًا.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const courseFilter = mongoose.isValidObjectId(courseId)
      ? { $or: [{ _id: new mongoose.Types.ObjectId(courseId) }, { clientId: courseId }] }
      : { clientId: courseId };

    const courseDoc = await CourseModel.findOne({
      userId: userObjectId,
      isDeleted: false,
      ...courseFilter,
    }).lean();

    if (!courseDoc) {
      return {
        course: null,
        units: [],
        lessons: [],
        reports: [],
        dbError: null,
      };
    }

    const [unitDocs, lessonDocs, reportDocs] = await Promise.all([
      CourseUnitModel.find({
        userId: userObjectId,
        courseClientId: courseDoc.clientId,
        isDeleted: false,
      })
        .sort({ orderIndex: 1, createdAt: 1 })
        .lean(),
      LessonModel.find({
        userId: userObjectId,
        courseClientId: courseDoc.clientId,
        isDeleted: false,
      })
        .sort({ orderIndex: 1, createdAt: 1 })
        .lean(),
      ReportModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    return {
      course: serializeCourse(courseDoc),
      units: unitDocs.map((u) => serializeCourseUnit(u)),
      lessons: lessonDocs.map((l) => serializeLesson(l)),
      reports: reportDocs.map((r) => serializeReport(r)),
      dbError: null,
    };
  } catch (err) {
    console.error('[loadSingleCourseData]', err);
    return {
      course: null,
      units: [],
      lessons: [],
      reports: [],
      dbError: 'تعذر تحميل بيانات الكورس من الخادم.',
    };
  }
}

/**
 * Loads a single Lesson along with its parent Course, siblings for Prev/Next nav, and Reports.
 */
export async function loadSingleLessonData(
  userId: string,
  courseId: string,
  lessonId: string
): Promise<{
  course: CourseItem | null;
  units: CourseUnitItem[];
  lessons: LessonItem[];
  lesson: LessonItem | null;
  reports: ReportItem[];
  dbError: string | null;
}> {
  const courseData = await loadSingleCourseData(userId, courseId);
  const matchedLesson =
    courseData.lessons.find(
      (l) => l.clientId === lessonId || l._id === lessonId
    ) ?? null;

  return {
    ...courseData,
    lesson: matchedLesson,
  };
}

export async function loadUserStudyTopicsWorkspace(userId: string): Promise<{
  topics: StudyTopicItem[];
  sections: StudySectionItem[];
  dbError: string | null;
}> {
  if (!isDatabaseConfigured() || !mongoose.isValidObjectId(userId)) {
    return {
      topics: [],
      sections: [],
      dbError: 'قاعدة البيانات غير متاحة حاليًا.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const [topicDocs, sectionDocs] = await Promise.all([
      StudyTopicModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ updatedAt: -1 })
        .lean(),
      StudySectionModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ orderIndex: 1, createdAt: 1 })
        .lean(),
    ]);

    return {
      topics: topicDocs.map((t) => serializeStudyTopic(t)),
      sections: sectionDocs.map((s) => serializeStudySection(s)),
      dbError: null,
    };
  } catch (err) {
    console.error('[loadUserStudyTopicsWorkspace]', err);
    return {
      topics: [],
      sections: [],
      dbError: 'تعذر تحميل مواضيع المذاكرة حاليًا.',
    };
  }
}

export async function loadSingleStudyTopicData(
  userId: string,
  topicId: string
): Promise<{
  topic: StudyTopicItem | null;
  sections: StudySectionItem[];
  dbError: string | null;
}> {
  if (!isDatabaseConfigured() || !mongoose.isValidObjectId(userId)) {
    return {
      topic: null,
      sections: [],
      dbError: 'قاعدة البيانات غير متاحة حاليًا.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const filter = mongoose.isValidObjectId(topicId)
      ? {
          userId: userObjectId,
          isDeleted: false,
          $or: [{ _id: new mongoose.Types.ObjectId(topicId) }, { clientId: topicId }],
        }
      : { userId: userObjectId, clientId: topicId, isDeleted: false };

    const topicDoc = await StudyTopicModel.findOne(filter).lean();
    if (!topicDoc) {
      return { topic: null, sections: [], dbError: null };
    }

    const sectionDocs = await StudySectionModel.find({
      userId: userObjectId,
      topicClientId: topicDoc.clientId,
      isDeleted: false,
    })
      .sort({ orderIndex: 1, createdAt: 1 })
      .lean();

    return {
      topic: serializeStudyTopic(topicDoc),
      sections: sectionDocs.map((s) => serializeStudySection(s)),
      dbError: null,
    };
  } catch (err) {
    console.error('[loadSingleStudyTopicData]', err);
    return {
      topic: null,
      sections: [],
      dbError: 'تعذر تحميل تفاصيل موضوع المذاكرة.',
    };
  }
}
