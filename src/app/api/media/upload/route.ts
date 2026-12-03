import { NextResponse } from 'next/server';
import { internalServerError, requireAuthAndDb } from '@/lib/api-helpers';
import {
  isAllowedMediaMime,
  MAX_DIRECT_UPLOAD_BYTES,
  uploadBufferToGridFS,
} from '@/lib/gridfs';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'الملف المرفق مطلوب.' },
        { status: 400 }
      );
    }

    const mimeType = (file.type || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!isAllowedMediaMime(mimeType)) {
      return NextResponse.json(
        { error: 'نوع الملف غير مدعوم. المسموح: الصور وPDF فقط.' },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: 'الملف فارغ.' }, { status: 400 });
    }

    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'حجم الملف يتجاوز حد الرفع المباشر — استخدم الرفع المجزأ.' },
        { status: 413 }
      );
    }

    const attachmentId =
      typeof formData.get('attachmentId') === 'string'
        ? String(formData.get('attachmentId'))
        : undefined;
    const reportClientId =
      typeof formData.get('reportClientId') === 'string'
        ? String(formData.get('reportClientId'))
        : undefined;

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadBufferToGridFS({
      buffer,
      filename: file.name || `upload-${Date.now()}`,
      contentType: mimeType,
      userId: auth.user.id,
      attachmentId,
      reportClientId,
    });

    return NextResponse.json(
      {
        fileId: uploaded.fileId,
        mimeType,
        sizeBytes: uploaded.sizeBytes,
      },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/media/upload', err);
  }
}
