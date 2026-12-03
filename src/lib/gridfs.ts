import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { connectToDatabase } from '@/lib/mongodb';

export const MAX_MEDIA_FILE_BYTES = 25 * 1024 * 1024; // 25MB
export const MAX_DIRECT_UPLOAD_BYTES = 3.5 * 1024 * 1024; // 3.5MB (safely below Vercel 4.5MB limit)

export const ALLOWED_MEDIA_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function isAllowedMediaMime(mime: string): boolean {
  const normalized = mime.split(';')[0].trim().toLowerCase();
  return ALLOWED_MEDIA_MIME_TYPES.has(normalized);
}

/**
 * Returns the GridFS bucket backed by the cached Mongoose connection.
 */
export async function getMediaBucket() {
  const conn = await connectToDatabase();
  const db = conn.connection.db;
  if (!db) {
    throw new Error('Database handle is not initialized.');
  }
  return new mongoose.mongo.GridFSBucket(db, {
    bucketName: 'research_media',
  });
}

/**
 * Uploads an in-memory Buffer cleanly into MongoDB GridFS (`research_media`).
 */
export async function uploadBufferToGridFS(params: {
  buffer: Buffer;
  filename: string;
  contentType: string;
  userId: string;
  attachmentId?: string;
  reportClientId?: string;
}): Promise<{ fileId: string; sizeBytes: number }> {
  const bucket = await getMediaBucket();

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(params.filename, {
      metadata: {
        userId: params.userId,
        contentType: params.contentType,
        originalName: params.filename,
        attachmentId: params.attachmentId ?? null,
        reportClientId: params.reportClientId ?? null,
      },
    });

    Readable.from(params.buffer)
      .pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => {
        resolve({
          fileId: String(uploadStream.id),
          sizeBytes: params.buffer.length,
        });
      });
  });
}

export interface GridFSFileRecord {
  _id: mongoose.Types.ObjectId;
  length: number;
  filename: string;
  uploadDate: Date;
  metadata?: {
    userId?: string;
    contentType?: string;
    originalName?: string;
  };
}

/**
 * Verifies file existence AND ownership (`metadata.userId === userId`) in GridFS.
 */
export async function findOwnedGridFSFile(
  fileId: string,
  userId: string
): Promise<GridFSFileRecord | null> {
  if (!mongoose.isValidObjectId(fileId)) {
    return null;
  }

  const bucket = await getMediaBucket();
  const objectId = new mongoose.Types.ObjectId(fileId);
  const file = (await bucket
    .find({ _id: objectId })
    .next()) as GridFSFileRecord | null;

  if (!file || file.metadata?.userId !== userId) {
    return null;
  }

  return file;
}

/**
 * Opens a Web ReadableStream backed by GridFS download stream for Next.js Response.
 */
export async function openOwnedGridFSWebStream(
  fileObjectId: mongoose.Types.ObjectId
): Promise<ReadableStream<Uint8Array>> {
  const bucket = await getMediaBucket();
  const nodeStream = bucket.openDownloadStream(fileObjectId);

  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on('data', (chunk: Buffer) => {
        controller.enqueue(new Uint8Array(chunk));
      });
      nodeStream.on('end', () => {
        controller.close();
      });
      nodeStream.on('error', (err) => {
        controller.error(err);
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}

/**
 * Deletes a user-owned GridFS binary file cleanly.
 */
export async function deleteOwnedGridFSFile(
  fileId: string,
  userId: string
): Promise<boolean> {
  const owned = await findOwnedGridFSFile(fileId, userId);
  if (!owned) {
    return false;
  }
  const bucket = await getMediaBucket();
  await bucket.delete(owned._id);
  return true;
}
