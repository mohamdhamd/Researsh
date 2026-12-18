import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import type { IReportNote, IReportReference } from '@/models/Report';
import type { StudyCheckQuestionItem, StudySectionStatus } from '@/types';

export interface IStudySection extends Document {
  clientId: string;
  userId: Types.ObjectId;
  topicClientId: string;
  title: string;
  tldr: string;
  orderIndex: number;
  status: StudySectionStatus;
  contentJson: unknown;
  plainText: string;
  keyTakeaways: string[];
  quickCheck: StudyCheckQuestionItem[];
  notes: IReportNote[];
  references: IReportReference[];
  version: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StudyCheckQuestionSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const SectionReferenceSchema = new Schema(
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

const SectionNoteSchema = new Schema(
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

const StudySectionSchema = new Schema<IStudySection>(
  {
    clientId: { type: String, required: true, trim: true, index: true },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    topicClientId: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 260 },
    tldr: { type: String, default: '', trim: true, maxlength: 2000 },
    orderIndex: { type: Number, default: 0, index: true },
    status: {
      type: String,
      enum: ['not_started', 'studying', 'understood'],
      default: 'not_started',
      index: true,
    },
    contentJson: { type: Schema.Types.Mixed, default: null },
    plainText: { type: String, default: '' },
    keyTakeaways: { type: [String], default: [] },
    quickCheck: { type: [StudyCheckQuestionSchema], default: [] },
    notes: { type: [SectionNoteSchema], default: [] },
    references: { type: [SectionReferenceSchema], default: [] },
    version: { type: Number, default: 1, min: 1 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'research_study_sections' }
);

StudySectionSchema.index({ userId: 1, clientId: 1 }, { unique: true });
StudySectionSchema.index({ userId: 1, topicClientId: 1, orderIndex: 1 });
StudySectionSchema.index({ userId: 1, updatedAt: -1 });

export const StudySectionModel: Model<IStudySection> =
  mongoose.models.StudySection ||
  mongoose.model<IStudySection>('StudySection', StudySectionSchema);
