import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import {
  isAllowedMediaMime,
  MAX_MEDIA_FILE_BYTES,
  uploadBufferToGridFS,
} from '@/lib/gridfs';
import { MediaUploadChunkModel } from '@/models/MediaUploadChunk';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const CompleteUploadSchema = z.object({
  uploadId: z.string().trim().min(4).max(80),
  totalChunks: z.number().int().min(1).max(15),
  fileName: z.string().trim().min(1).max(250),
  mimeType: z.string().trim().min(3).max(120),
  attachmentId: z.string().trim().max(80).optional(),
  reportClientId: z.string().trim().max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const parsed = await parseValidatedBody(request, CompleteUploadSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { uploadId, totalChunks, fileName, mimeType, attachmentId, reportClientId } =
      parsed.data;
    const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();

    if (!isAllowedMediaMime(normalizedMime)) {
      return NextResponse.json(
        { error: 'نوع الملف غير مدعوم.' },
        { status: 400 }
      );
    }

    const chunks = await MediaUploadChunkModel.find({
      userId: auth.userObjectId,
      uploadId,
    })
      .sort({ chunkIndex: 1 })
      .lean();

    if (chunks.length !== totalChunks) {
      return NextResponse.json(
        { error: 'بعض أجزاء الملف مفقودة. أعد المحاولة.' },
        { status: 400 }
      );
    }

    for (let i = 0; i < chunks.length; i += 1) {
      if (chunks[i].chunkIndex !== i) {
        return NextResponse.json(
          { error: 'ترتيب أجزاء الملف غير مكتمل.' },
          { status: 400 }
        );
      }
    }

    const totalSize = chunks.reduce(
      (sum, c) => sum + (c.data ? c.data.length : 0),
      0
    );
    if (totalSize <= 0 || totalSize > MAX_MEDIA_FILE_BYTES) {
      await MediaUploadChunkModel.deleteMany({
        userId: auth.userObjectId,
        uploadId,
      });
      return NextResponse.json(
        { error: 'إجمالي حجم الملف يتجاوز الحد الأقصى (25MB).' },
        { status: 413 }
      );
    }

    const combined = Buffer.concat(
      chunks.map((c) => Buffer.from(c.data as unknown as Uint8Array))
    );

    const uploaded = await uploadBufferToGridFS({
      buffer: combined,
      filename: fileName,
      contentType: normalizedMime,
      userId: auth.user.id,
      attachmentId,
      reportClientId,
    });

    await MediaUploadChunkModel.deleteMany({
      userId: auth.userObjectId,
      uploadId,
    });

    return NextResponse.json(
      {
        fileId: uploaded.fileId,
        mimeType: normalizedMime,
        sizeBytes: uploaded.sizeBytes,
      },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/media/upload-complete', err);
  }
}
