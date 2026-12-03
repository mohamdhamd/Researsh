import { NextResponse } from 'next/server';
import { internalServerError, requireAuthAndDb } from '@/lib/api-helpers';
import { isAllowedMediaMime } from '@/lib/gridfs';
import { MediaUploadChunkModel } from '@/models/MediaUploadChunk';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MAX_CHUNK_BYTES = 2.5 * 1024 * 1024;
const MAX_CHUNKS = 15;

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const formData = await request.formData();
    const uploadId = String(formData.get('uploadId') ?? '').trim();
    const chunkIndex = Number(formData.get('chunkIndex'));
    const totalChunks = Number(formData.get('totalChunks'));
    const fileName = String(formData.get('fileName') ?? 'attachment').trim();
    const mimeType = String(formData.get('mimeType') ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const chunkBlob = formData.get('chunk');

    if (
      !uploadId ||
      uploadId.length > 80 ||
      !Number.isInteger(chunkIndex) ||
      !Number.isInteger(totalChunks) ||
      totalChunks < 1 ||
      totalChunks > MAX_CHUNKS ||
      chunkIndex < 0 ||
      chunkIndex >= totalChunks
    ) {
      return NextResponse.json(
        { error: 'معاملات الجزء المرفوع غير صالحة.' },
        { status: 400 }
      );
    }

    if (!isAllowedMediaMime(mimeType)) {
      return NextResponse.json(
        { error: 'نوع الملف غير مدعوم.' },
        { status: 400 }
      );
    }

    if (!(chunkBlob instanceof Blob) || chunkBlob.size <= 0 || chunkBlob.size > MAX_CHUNK_BYTES) {
      return NextResponse.json(
        { error: 'حجم الجزء المرفوع غير صالح.' },
        { status: 400 }
      );
    }

    const data = Buffer.from(await chunkBlob.arrayBuffer());

    await MediaUploadChunkModel.findOneAndUpdate(
      { userId: auth.userObjectId, uploadId, chunkIndex },
      {
        $set: {
          totalChunks,
          fileName: fileName.slice(0, 250),
          mimeType,
          data,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        $setOnInsert: {
          userId: auth.userObjectId,
          uploadId,
          chunkIndex,
        },
      },
      { upsert: true }
    );

    return NextResponse.json(
      { ok: true, uploadId, chunkIndex },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('POST /api/media/upload-chunk', err);
  }
}
