import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import type { CourseLevel } from '@/types';

export interface ICourse extends Document {
  clientId: string;
  userId: Types.ObjectId;
  title: string;
  description: string;
  category: string;
  level: CourseLevel;
  accentColor: string;
  tags: string[];
  youtubeTarget: boolean;
  isArchived?: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CourseSchema = new Schema<ICourse>(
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
    category: { type: String, default: 'محاسبة مالية', trim: true, maxlength: 80 },
    level: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'beginner',
    },
    accentColor: { type: String, default: '#0F766E', trim: true },
    tags: { type: [String], default: [] },
    youtubeTarget: { type: Boolean, default: true },
    isArchived: { type: Boolean, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'research_courses' }
);

CourseSchema.index({ userId: 1, clientId: 1 }, { unique: true });
CourseSchema.index({ userId: 1, isDeleted: 1, updatedAt: -1 });

export const CourseModel: Model<ICourse> =
  mongoose.models.Course || mongoose.model<ICourse>('Course', CourseSchema);
