import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  assertKeyBelongsToUser,
  createPresignedGetUrl,
  isR2Configured,
} from '@/lib/storage/r2';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: 'يرجى تسجيل الدخول.' },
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

  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key')?.trim() ?? '';
  const download = searchParams.get('download') === '1';
  const fileName = searchParams.get('name')?.trim() || undefined;

  if (!key) {
    return NextResponse.json({ error: 'معامل key مطلوب.' }, { status: 400 });
  }

  try {
    assertKeyBelongsToUser(key, user.id);
    const signed = await createPresignedGetUrl({
      r2Key: key,
      download,
      fileName,
      expiresInSeconds: 900,
    });
    return NextResponse.json(signed, { status: 200 });
  } catch (err) {
    const status = (err as { status?: number }).status ?? 500;
    const msg =
      err instanceof Error ? err.message : 'تعذر تجهيز رابط التحميل.';
    return NextResponse.json({ error: msg }, { status });
  }
}
