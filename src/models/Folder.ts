import mongoose, { Schema, type Model, type Types } from 'mongoose';

export interface IFolder {
  clientId: string;
  userId: Types.ObjectId;
  name: string;
  color: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FolderSchema = new Schema<IFolder>(
  {
    clientId: { type: String, required: true, index: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    color: { type: String, default: '#0F766E', trim: true },
    isDeleted: { type: Boolean, default: false, index: true }
  },
  {
    timestamps: true
  }
);

FolderSchema.index({ userId: 1, clientId: 1 }, { unique: true });
FolderSchema.index({ userId: 1, isDeleted: 1, updatedAt: -1 });

export const FolderModel: Model<IFolder> =
  mongoose.models.Folder || mongoose.model<IFolder>('Folder', FolderSchema);
