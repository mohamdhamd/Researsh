import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/auth';
import {
  assertKeyBelongsToUser,
  deleteR2Object,
  isR2Configured,
} from '@/lib/storage/r2';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DeleteObjectSchema = z.object({
  r2Key: z.string().trim().min(1).max(500),
});

export async function DELETE(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'صيغة الطلب غير صالحة.' },
      { status: 400 }
    );
  }

  const parsed = DeleteObjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'مفتاح الملف غير صالح.' }, { status: 400 });
  }

  try {
    assertKeyBelongsToUser(parsed.data.r2Key, user.id);
    await deleteR2Object(parsed.data.r2Key);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    const status = (err as { status?: number }).status ?? 500;
    const msg =
      err instanceof Error ? err.message : 'تعذر حذف الملف من Cloudflare R2.';
    return NextResponse.json({ error: msg }, { status });
  }
}
