import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { AttachmentKind, ReferenceType, ReportStatus } from '@/types';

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
  tags: string[];
  status: ReportStatus;
  contentJson: unknown;
  plainText: string;
  references: IReportReference[];
  notes: IReportNote[];
  attachments: IReportAttachment[];
  version: number;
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
      enum: ['image', 'pdf', 'image_link', 'pdf_link', 'video_link'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    caption: { type: String, default: '', trim: true },
    fileId: { type: String, trim: true },
    externalUrl: { type: String, trim: true },
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number },
    createdAt: { type: Date, default: () => new Date() },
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
    version: { type: Number, default: 1, min: 1 },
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
