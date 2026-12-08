import mongoose from 'mongoose';
import type { ZodError } from 'zod';
import type {
  FolderItem,
  InboxItem,
  InboxItemKind,
  InboxItemStatus,
  RecallCardItem,
  ReportAttachmentItem,
  ReportItem,
  ReportNoteItem,
  ReportReferenceItem,
  StructuredSummary,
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
