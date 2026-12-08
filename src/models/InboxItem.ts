import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import type { InboxItemKind, InboxItemStatus } from '@/types';

export interface IInboxItem extends Document {
  clientId: string;
  userId: Types.ObjectId;
  kind: InboxItemKind;
  content: string;
  url: string;
  attachmentId: string | null;
  inlineThumbnail: string;
  status: InboxItemStatus;
  convertedReportClientId: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const InboxItemSchema = new Schema<IInboxItem>(
  {
    clientId: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ['thought', 'link', 'image'],
      default: 'thought',
    },
    content: {
      type: String,
      default: '',
      maxlength: 20000,
    },
    url: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    attachmentId: {
      type: String,
      default: null,
    },
    inlineThumbnail: {
      type: String,
      default: '',
      maxlength: 300000,
    },
    status: {
      type: String,
      enum: ['open', 'converted', 'archived'],
      default: 'open',
      index: true,
    },
    convertedReportClientId: {
      type: String,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

InboxItemSchema.index({ userId: 1, clientId: 1 }, { unique: true });
InboxItemSchema.index({ userId: 1, updatedAt: -1 });
InboxItemSchema.index({ userId: 1, status: 1, isDeleted: 1 });

export const InboxItemModel: Model<IInboxItem> =
  mongoose.models.InboxItem || mongoose.model<IInboxItem>('InboxItem', InboxItemSchema);
