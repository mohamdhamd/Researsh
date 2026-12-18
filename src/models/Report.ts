import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type {
  AttachmentKind,
  RecallConfidence,
  ReferenceType,
  ReportStatus,
  StructuredSummary,
} from '@/types';

export interface IRecallCard {
  id: string;
  question: string;
  answer: string;
  confidence?: RecallConfidence;
  lastReviewedAt?: Date | null;
}

export interface IStructuredSummaryTerm {
  term: string;
  meaning: string;
}

export interface IStructuredSummary {
  tldr: string;
  keyPoints: string[];
  keyTerms?: IStructuredSummaryTerm[];
  actionableTakeaway?: string;
  style?: StructuredSummary['style'];
  updatedAt: Date;
}

export interface IReportReference {
  id: string;
  title: string;
  url: string;
  type: ReferenceType;
  summary: string;
  createdAt: Date;
}

export interface IReportNote {
  id: string;
  quote: string;
  noteText: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IReportAttachment {
  id: string;
  kind: AttachmentKind;
  title: string;
  caption?: string;
  fileId?: string;
  r2Key?: string;
  externalUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt: Date;
}

export interface IReport {
  clientId: string;
  userId: Types.ObjectId;
  folderId: string | null;
  title: string;
  summary: string;
  structuredSummary?: IStructuredSummary | null;
  tags: string[];
  status: ReportStatus;
  contentJson: unknown;
  plainText: string;
  references: IReportReference[];
  notes: IReportNote[];
  attachments: IReportAttachment[];
  recallCards: IRecallCard[];
  lastReviewedAt: Date | null;
  personalDecision: string;
  relatedReportIds: string[];
  version: number;
  isArchived?: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ReferenceSchema = new Schema<IReportReference>(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    url: { type: String, default: '', trim: true },
    type: {
      type: String,
      enum: ['article', 'paper', 'video', 'book', 'other'],
      default: 'article',
    },
    summary: { type: String, default: '', trim: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const EmbeddedNoteSchema = new Schema<IReportNote>(
  {
    id: { type: String, required: true, trim: true },
    quote: { type: String, default: '', trim: true },
    noteText: { type: String, required: true, trim: true },
    color: { type: String, default: '#FEF3C7', trim: true },
    createdAt: { type: Date, default: () => new Date() },
    updatedAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const EmbeddedAttachmentSchema = new Schema<IReportAttachment>(
  {
    id: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ['image', 'pdf', 'audio', 'image_link', 'pdf_link', 'video_link'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    caption: { type: String, default: '', trim: true },
    fileId: { type: String, trim: true },
    r2Key: { type: String, trim: true },
    externalUrl: { type: String, trim: true },
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const RecallCardSchema = new Schema<IRecallCard>(
  {
    id: { type: String, required: true, trim: true },
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true, trim: true },
    confidence: {
      type: String,
      enum: ['hard', 'good', 'easy'],
    },
    lastReviewedAt: { type: Date, default: null },
  },
  { _id: false }
);

const StructuredSummaryTermSchema = new Schema<IStructuredSummaryTerm>(
  {
    term: { type: String, required: true, trim: true },
    meaning: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const StructuredSummarySchema = new Schema<IStructuredSummary>(
  {
    tldr: { type: String, required: true, trim: true },
    keyPoints: { type: [String], default: [] },
    keyTerms: { type: [StructuredSummaryTermSchema], default: [] },
    actionableTakeaway: { type: String, default: '', trim: true },
    style: {
      type: String,
      enum: ['brief', 'balanced', 'detailed'],
    },
    updatedAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const ReportSchema = new Schema<IReport>(
  {
    clientId: { type: String, required: true, index: true, trim: true },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    folderId: { type: String, default: null, index: true },
    title: { type: String, required: true, trim: true },
    summary: { type: String, default: '', trim: true },
    structuredSummary: { type: StructuredSummarySchema, default: null },
    tags: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['new', 'studying', 'completed'],
      default: 'new',
      index: true,
    },
    contentJson: { type: Schema.Types.Mixed, default: null },
    plainText: { type: String, default: '' },
    references: { type: [ReferenceSchema], default: [] },
    notes: { type: [EmbeddedNoteSchema], default: [] },
    attachments: { type: [EmbeddedAttachmentSchema], default: [] },
    recallCards: { type: [RecallCardSchema], default: [] },
    lastReviewedAt: { type: Date, default: null },
    personalDecision: { type: String, default: '' },
    relatedReportIds: { type: [String], default: [] },
    version: { type: Number, default: 1, min: 1 },
    isArchived: { type: Boolean, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  {
    timestamps: true,
  }
);

ReportSchema.index({ userId: 1, clientId: 1 }, { unique: true });
ReportSchema.index({ userId: 1, isDeleted: 1, updatedAt: -1 });
ReportSchema.index({ userId: 1, folderId: 1, status: 1 });

export const ReportModel: Model<IReport> =
  mongoose.models.Report || mongoose.model<IReport>('Report', ReportSchema);
