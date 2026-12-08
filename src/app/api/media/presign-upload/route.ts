import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/auth';
import { formatZodError } from '@/lib/serializers';
import {
  buildUserObjectKey,
  createPresignedPutUrl,
  isR2Configured,
  validateR2UploadRequest,
} from '@/lib/storage/r2';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PresignUploadSchema = z.object({
  reportClientId: z.string().trim().min(1).max(80),
  attachmentId: z.string().trim().min(1).max(80),
  fileName: z.string().trim().max(260).optional().default('file'),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().positive(),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: 'يرجى تسجيل الدخول للرفع السحابي.' },
      { status: 401 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      {
        configured: false,
        error: 'مفاتيح Cloudflare R2 غير مفعّلة بعد',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'صيغة الطلب غير صالحة.' },
      { status: 400 }
    );
  }

  const parsed = PresignUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const check = validateR2UploadRequest(
    parsed.data.mimeType,
    parsed.data.sizeBytes
  );
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  try {
    const r2Key = buildUserObjectKey(
      user.id,
      parsed.data.reportClientId,
      parsed.data.attachmentId,
      check.ext
    );
    const uploadUrl = await createPresignedPutUrl({
      r2Key,
      contentType: check.normalizedMime,
      expiresInSeconds: 600,
    });

    return NextResponse.json(
      {
        uploadUrl,
        r2Key,
        normalizedMime: check.normalizedMime,
        expiresIn: 600,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error('[POST /api/media/presign-upload]', err);
    return NextResponse.json(
      { error: 'تعذر تجهيز رابط الرفع المباشر إلى Cloudflare R2.' },
      { status: 500 }
    );
  }
}
