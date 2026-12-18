import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import type {
  ExtractedFormulaItem,
  LessonQuizItem,
  LessonStudyStatus,
  TeachingPrepItem,
} from '@/types';
import type { IReportNote, IReportReference } from '@/models/Report';

export interface ILesson extends Document {
  clientId: string;
  userId: Types.ObjectId;
  courseClientId: string;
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
  references: IReportReference[];
  notes: IReportNote[];
  linkedReportClientIds: string[];
  version: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FormulaVariableSchema = new Schema(
  {
    symbol: { type: String, required: true, trim: true },
    meaning: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const ExtractedFormulaSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, default: '', trim: true },
    latex: { type: String, default: '', trim: true },
    variables: { type: [FormulaVariableSchema], default: [] },
    practicalMeaning: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const LessonQuizSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    question: { type: String, required: true, trim: true },
    options: { type: [String], default: [] },
    correctIndex: { type: Number, default: 0, min: 0 },
    explanation: { type: String, default: '', trim: true },
    lastAnswerIndex: { type: Number, default: null },
  },
  { _id: false }
);

const TeachingPrepSchema = new Schema(
  {
    hook: { type: String, default: '' },
    realLifeAnalogy: { type: String, default: '' },
    visualSlideIdeas: { type: [String], default: [] },
    commonMistakes: { type: [String], default: [] },
    scriptNotes: { type: String, default: '' },
    estimatedMinutes: { type: Number, min: 1 },
  },
  { _id: false }
);

const LessonReferenceSchema = new Schema(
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

const LessonNoteSchema = new Schema(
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

const LessonSchema = new Schema<ILesson>(
  {
    clientId: { type: String, required: true, trim: true, index: true },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    courseClientId: { type: String, required: true, trim: true, index: true },
    unitClientId: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 260 },
    summary: { type: String, default: '', trim: true, maxlength: 2000 },
    orderIndex: { type: Number, default: 0, index: true },
    studyStatus: {
      type: String,
      enum: ['not_started', 'studying', 'mastered', 'ready_to_film', 'filmed'],
      default: 'not_started',
      index: true,
    },
    contentJson: { type: Schema.Types.Mixed, default: null },
    plainText: { type: String, default: '' },
    extractedFormulas: { type: [ExtractedFormulaSchema], default: [] },
    quiz: { type: [LessonQuizSchema], default: [] },
    teachingPrep: { type: TeachingPrepSchema, default: () => ({}) },
    references: { type: [LessonReferenceSchema], default: [] },
    notes: { type: [LessonNoteSchema], default: [] },
    linkedReportClientIds: { type: [String], default: [] },
    version: { type: Number, default: 1, min: 1 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'research_lessons' }
);

LessonSchema.index({ userId: 1, clientId: 1 }, { unique: true });
LessonSchema.index({ userId: 1, courseClientId: 1, unitClientId: 1, orderIndex: 1 });
LessonSchema.index({ userId: 1, updatedAt: -1 });

export const LessonModel: Model<ILesson> =
  mongoose.models.Lesson || mongoose.model<ILesson>('Lesson', LessonSchema);
