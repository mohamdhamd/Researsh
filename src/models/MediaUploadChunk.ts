import mongoose, { Schema, type Model, type Types } from 'mongoose';

export interface IMediaUploadChunk {
  userId: Types.ObjectId;
  uploadId: string;
  chunkIndex: number;
  totalChunks: number;
  fileName: string;
  mimeType: string;
  data: Buffer;
  expiresAt: Date;
}

const MediaUploadChunkSchema = new Schema<IMediaUploadChunk>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  uploadId: { type: String, required: true, trim: true },
  chunkIndex: { type: Number, required: true, min: 0 },
  totalChunks: { type: Number, required: true, min: 1 },
  fileName: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  data: { type: Buffer, required: true },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 60 * 60 * 1000),
    expires: 0,
  },
});

MediaUploadChunkSchema.index(
  { userId: 1, uploadId: 1, chunkIndex: 1 },
  { unique: true }
);

export const MediaUploadChunkModel: Model<IMediaUploadChunk> =
  mongoose.models.MediaUploadChunk ||
  mongoose.model<IMediaUploadChunk>('MediaUploadChunk', MediaUploadChunkSchema);
