import mongoose from 'mongoose';
import type { ZodError } from 'zod';
import type {
  CourseItem,
  CourseLevel,
  CourseUnitItem,
  ExtractedFormulaItem,
  FolderItem,
  InboxItem,
  InboxItemKind,
  InboxItemStatus,
  LessonItem,
  LessonQuizItem,
  LessonStudyStatus,
  RecallCardItem,
  ReportAttachmentItem,
  ReportItem,
  ReportNoteItem,
  ReportReferenceItem,
  StructuredSummary,
  StudyCheckQuestionItem,
  StudySectionItem,
  StudySectionStatus,
  StudyTopicItem,
  TeachingPrepItem,
} from '@/types';

interface RawFolderDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  name: string;
  color?: string;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

interface RawReferenceDoc {
  id: string;
  title: string;
  url?: string;
  type?: ReportReferenceItem['type'];
  summary?: string;
  createdAt?: Date | string;
}

interface RawNoteDoc {
  id: string;
  quote?: string;
  noteText: string;
  color?: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

interface RawAttachmentDoc {
  id: string;
  kind?: ReportAttachmentItem['kind'];
  title: string;
  caption?: string;
  fileId?: string;
  r2Key?: string;
  externalUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt?: Date | string;
}

interface RawRecallCardDoc {
  id: string;
  question: string;
  answer: string;
  confidence?: RecallCardItem['confidence'];
  lastReviewedAt?: Date | string | null;
}

interface RawInboxItemDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  kind?: InboxItemKind;
  content?: string;
  url?: string;
  attachmentId?: string | null;
  inlineThumbnail?: string;
  status?: InboxItemStatus;
  convertedReportClientId?: string | null;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

interface RawStructuredSummaryDoc {
  tldr?: string;
  keyPoints?: string[];
  keyTerms?: Array<{ term: string; meaning: string }>;
  actionableTakeaway?: string;
  style?: StructuredSummary['style'];
  updatedAt?: Date | string;
}

interface RawReportDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  folderId?: string | null;
  title: string;
  summary?: string;
  structuredSummary?: RawStructuredSummaryDoc | null;
  tags?: string[];
  status?: ReportItem['status'];
  contentJson?: unknown;
  plainText?: string;
  references?: RawReferenceDoc[];
  notes?: RawNoteDoc[];
  attachments?: RawAttachmentDoc[];
  recallCards?: RawRecallCardDoc[];
  lastReviewedAt?: Date | string | null;
  personalDecision?: string;
  relatedReportIds?: string[];
  version?: number;
  isArchived?: boolean;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

function toIsoString(value?: Date | string): string {
  if (!value) {
    return new Date().toISOString();
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Serializes a Folder Mongoose document or lean record for API/Client consumption.
 */
export function serializeFolder(doc: RawFolderDoc): FolderItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    name: doc.name,
    color: doc.color ?? '#0F766E',
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

/**
 * Serializes a Report Mongoose document or lean record for API/Client consumption.
 */
export function serializeReport(doc: RawReportDoc): ReportItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    folderId: doc.folderId ?? null,
    title: doc.title,
    summary: doc.summary ?? '',
    structuredSummary:
      doc.structuredSummary && doc.structuredSummary.tldr
        ? {
            tldr: doc.structuredSummary.tldr,
            keyPoints: Array.isArray(doc.structuredSummary.keyPoints)
              ? doc.structuredSummary.keyPoints
              : [],
            keyTerms: Array.isArray(doc.structuredSummary.keyTerms)
              ? doc.structuredSummary.keyTerms.map((t) => ({
                  term: t.term,
                  meaning: t.meaning,
                }))
              : [],
            actionableTakeaway: doc.structuredSummary.actionableTakeaway ?? '',
            style: doc.structuredSummary.style,
            updatedAt: toIsoString(doc.structuredSummary.updatedAt),
          }
        : null,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    status: doc.status ?? 'new',
    contentJson: doc.contentJson ?? null,
    plainText: doc.plainText ?? '',
    references: Array.isArray(doc.references)
      ? doc.references.map((ref) => ({
          id: ref.id,
          title: ref.title,
          url: ref.url ?? '',
          type: ref.type ?? 'article',
          summary: ref.summary ?? '',
          createdAt: toIsoString(ref.createdAt),
        }))
      : [],
    notes: Array.isArray(doc.notes)
      ? doc.notes.map((note) => ({
          id: note.id,
          quote: note.quote ?? '',
          noteText: note.noteText,
          color: note.color ?? '#FDE68A',
          createdAt: toIsoString(note.createdAt),
          updatedAt: toIsoString(note.updatedAt),
        }))
      : [],
    attachments: Array.isArray(doc.attachments)
      ? doc.attachments.map((att) => ({
          id: att.id,
          kind: att.kind ?? 'image',
          title: att.title,
          caption: att.caption ?? '',
          fileId: att.fileId,
          r2Key: att.r2Key,
          externalUrl: att.externalUrl,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          createdAt: toIsoString(att.createdAt),
        }))
      : [],
    recallCards: Array.isArray(doc.recallCards)
      ? doc.recallCards.map((card) => ({
          id: card.id,
          question: card.question,
          answer: card.answer,
          confidence: card.confidence,
          lastReviewedAt: card.lastReviewedAt
            ? toIsoString(card.lastReviewedAt)
            : null,
        }))
      : [],
    lastReviewedAt: doc.lastReviewedAt ? toIsoString(doc.lastReviewedAt) : null,
    personalDecision: doc.personalDecision ?? '',
    relatedReportIds: Array.isArray(doc.relatedReportIds)
      ? doc.relatedReportIds.map((id) => String(id)).filter(Boolean)
      : [],
    version: typeof doc.version === 'number' ? doc.version : 1,
    ...(typeof doc.isArchived === 'boolean' ? { isArchived: doc.isArchived } : {}),
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

/**
 * Serializes an InboxItem Mongoose document or lean record for API/Client consumption.
 */
export function serializeInboxItem(doc: RawInboxItemDoc): InboxItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    kind: doc.kind ?? 'thought',
    content: doc.content ?? '',
    url: doc.url ?? '',
    attachmentId: doc.attachmentId ?? null,
    inlineThumbnail: doc.inlineThumbnail ?? '',
    status: doc.status ?? 'open',
    convertedReportClientId: doc.convertedReportClientId ?? null,
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

interface RawCourseDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  title: string;
  description?: string;
  category?: string;
  level?: CourseLevel;
  accentColor?: string;
  tags?: string[];
  youtubeTarget?: boolean;
  isArchived?: boolean;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

interface RawCourseUnitDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  courseClientId: string;
  title: string;
  description?: string;
  orderIndex?: number;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

interface RawLessonDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  courseClientId: string;
  unitClientId: string;
  title: string;
  summary?: string;
  orderIndex?: number;
  studyStatus?: LessonStudyStatus;
  contentJson?: unknown;
  plainText?: string;
  extractedFormulas?: ExtractedFormulaItem[];
  quiz?: LessonQuizItem[];
  teachingPrep?: TeachingPrepItem;
  references?: RawReferenceDoc[];
  notes?: RawNoteDoc[];
  linkedReportClientIds?: string[];
  version?: number;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export function serializeCourse(doc: RawCourseDoc): CourseItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    title: doc.title,
    description: doc.description ?? '',
    category: doc.category ?? 'محاسبة مالية',
    level: doc.level ?? 'beginner',
    accentColor: doc.accentColor ?? '#0F766E',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    youtubeTarget: doc.youtubeTarget ?? true,
    ...(typeof doc.isArchived === 'boolean' ? { isArchived: doc.isArchived } : {}),
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function serializeCourseUnit(doc: RawCourseUnitDoc): CourseUnitItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    courseClientId: doc.courseClientId,
    title: doc.title,
    description: doc.description ?? '',
    orderIndex: typeof doc.orderIndex === 'number' ? doc.orderIndex : 0,
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function serializeLesson(doc: RawLessonDoc): LessonItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    courseClientId: doc.courseClientId,
    unitClientId: doc.unitClientId,
    title: doc.title,
    summary: doc.summary ?? '',
    orderIndex: typeof doc.orderIndex === 'number' ? doc.orderIndex : 0,
    studyStatus: doc.studyStatus ?? 'not_started',
    contentJson: doc.contentJson ?? null,
    plainText: doc.plainText ?? '',
    extractedFormulas: Array.isArray(doc.extractedFormulas)
      ? doc.extractedFormulas.map((f) => ({
          id: f.id,
          nameAr: f.nameAr,
          nameEn: f.nameEn ?? '',
          latex: f.latex ?? '',
          variables: Array.isArray(f.variables) ? f.variables : [],
          practicalMeaning: f.practicalMeaning ?? '',
        }))
      : [],
    quiz: Array.isArray(doc.quiz)
      ? doc.quiz.map((q) => ({
          id: q.id,
          question: q.question,
          options: Array.isArray(q.options) ? q.options : [],
          correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
          explanation: q.explanation ?? '',
          lastAnswerIndex:
            typeof q.lastAnswerIndex === 'number' ? q.lastAnswerIndex : null,
        }))
      : [],
    teachingPrep: doc.teachingPrep
      ? {
          hook: doc.teachingPrep.hook ?? '',
          realLifeAnalogy: doc.teachingPrep.realLifeAnalogy ?? '',
          visualSlideIdeas: Array.isArray(doc.teachingPrep.visualSlideIdeas)
            ? doc.teachingPrep.visualSlideIdeas
            : [],
          commonMistakes: Array.isArray(doc.teachingPrep.commonMistakes)
            ? doc.teachingPrep.commonMistakes
            : [],
          scriptNotes: doc.teachingPrep.scriptNotes ?? '',
          estimatedMinutes: doc.teachingPrep.estimatedMinutes,
        }
      : {},
    references: Array.isArray(doc.references)
      ? doc.references.map((ref) => ({
          id: ref.id,
          title: ref.title,
          url: ref.url ?? '',
          type: ref.type ?? 'article',
          summary: ref.summary ?? '',
          createdAt: toIsoString(ref.createdAt),
        }))
      : [],
    notes: Array.isArray(doc.notes)
      ? doc.notes.map((note) => ({
          id: note.id,
          quote: note.quote ?? '',
          noteText: note.noteText,
          color: note.color ?? '#FDE68A',
          createdAt: toIsoString(note.createdAt),
          updatedAt: toIsoString(note.updatedAt),
        }))
      : [],
    linkedReportClientIds: Array.isArray(doc.linkedReportClientIds)
      ? doc.linkedReportClientIds.map((id) => String(id)).filter(Boolean)
      : [],
    version: typeof doc.version === 'number' ? doc.version : 1,
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

interface RawStudyTopicDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  title: string;
  description?: string;
  category?: string;
  accentColor?: string;
  tags?: string[];
  sourceAi?: string;
  isArchived?: boolean;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

interface RawStudySectionDoc {
  _id: unknown;
  clientId: string;
  userId: unknown;
  topicClientId: string;
  title: string;
  tldr?: string;
  orderIndex?: number;
  status?: StudySectionStatus;
  contentJson?: unknown;
  plainText?: string;
  keyTakeaways?: string[];
  quickCheck?: StudyCheckQuestionItem[];
  notes?: RawNoteDoc[];
  references?: RawReferenceDoc[];
  version?: number;
  isDeleted?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export function serializeStudyTopic(doc: RawStudyTopicDoc): StudyTopicItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    title: doc.title,
    description: doc.description ?? '',
    category: doc.category ?? 'عام',
    accentColor: doc.accentColor ?? '#0F766E',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    sourceAi: doc.sourceAi ?? 'Gemini',
    ...(typeof doc.isArchived === 'boolean' ? { isArchived: doc.isArchived } : {}),
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function serializeStudySection(doc: RawStudySectionDoc): StudySectionItem {
  return {
    _id: String(doc._id),
    clientId: doc.clientId,
    userId: String(doc.userId),
    topicClientId: doc.topicClientId,
    title: doc.title,
    tldr: doc.tldr ?? '',
    orderIndex: typeof doc.orderIndex === 'number' ? doc.orderIndex : 0,
    status: doc.status ?? 'not_started',
    contentJson: doc.contentJson ?? null,
    plainText: doc.plainText ?? '',
    keyTakeaways: Array.isArray(doc.keyTakeaways) ? doc.keyTakeaways : [],
    quickCheck: Array.isArray(doc.quickCheck)
      ? doc.quickCheck.map((q) => ({
          id: q.id,
          question: q.question,
          answer: q.answer,
        }))
      : [],
    notes: Array.isArray(doc.notes)
      ? doc.notes.map((note) => ({
          id: note.id,
          quote: note.quote ?? '',
          noteText: note.noteText,
          color: note.color ?? '#FEF3C7',
          createdAt: toIsoString(note.createdAt),
          updatedAt: toIsoString(note.updatedAt),
        }))
      : [],
    references: Array.isArray(doc.references)
      ? doc.references.map((ref) => ({
          id: ref.id,
          title: ref.title,
          url: ref.url ?? '',
          type: ref.type ?? 'article',
          summary: ref.summary ?? '',
          createdAt: toIsoString(ref.createdAt),
        }))
      : [],
    version: typeof doc.version === 'number' ? doc.version : 1,
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

/**
 * Builds a user-scoped query matching either Mongo _id or offline UUID clientId.
 */
export function buildOwnedEntityFilter(
  id: string,
  userId: string
): Record<string, unknown> {
  const userObjectId = mongoose.isValidObjectId(userId)
    ? new mongoose.Types.ObjectId(userId)
    : userId;

  if (mongoose.isValidObjectId(id)) {
    return {
      userId: userObjectId,
      $or: [{ _id: new mongoose.Types.ObjectId(id) }, { clientId: id }],
    };
  }

  return {
    userId: userObjectId,
    clientId: id,
  };
}

/**
 * Formats the first Zod v4 validation issue cleanly without leaking internal structure.
 */
export function formatZodError(error: ZodError): string {
  const firstIssue = error.issues[0];
  if (!firstIssue) {
    return 'البيانات المدخلة غير صالحة.';
  }
  return firstIssue.message;
}
