import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface ICourseUnit extends Document {
  clientId: string;
  userId: Types.ObjectId;
  courseClientId: string;
  title: string;
  description: string;
  orderIndex: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CourseUnitSchema = new Schema<ICourseUnit>(
  {
    clientId: { type: String, required: true, trim: true, index: true },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    courseClientId: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    description: { type: String, default: '', trim: true, maxlength: 1500 },
    orderIndex: { type: Number, default: 0, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'research_course_units' }
);

CourseUnitSchema.index({ userId: 1, clientId: 1 }, { unique: true });
CourseUnitSchema.index({ userId: 1, courseClientId: 1, orderIndex: 1 });

export const CourseUnitModel: Model<ICourseUnit> =
  mongoose.models.CourseUnit ||
  mongoose.model<ICourseUnit>('CourseUnit', CourseUnitSchema);
