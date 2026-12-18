import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface IStudyTopic extends Document {
  clientId: string;
  userId: Types.ObjectId;
  title: string;
  description: string;
  category: string;
  accentColor: string;
  tags: string[];
  sourceAi: string;
  isArchived?: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StudyTopicSchema = new Schema<IStudyTopic>(
  {
    clientId: { type: String, required: true, trim: true, index: true },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    category: { type: String, default: 'عام', trim: true, maxlength: 80 },
    accentColor: { type: String, default: '#0F766E', trim: true },
    tags: { type: [String], default: [] },
    sourceAi: { type: String, default: 'Gemini', trim: true, maxlength: 60 },
    isArchived: { type: Boolean, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'research_study_topics' }
);

StudyTopicSchema.index({ userId: 1, clientId: 1 }, { unique: true });
StudyTopicSchema.index({ userId: 1, isDeleted: 1, updatedAt: -1 });

export const StudyTopicModel: Model<IStudyTopic> =
  mongoose.models.StudyTopic ||
  mongoose.model<IStudyTopic>('StudyTopic', StudyTopicSchema);
