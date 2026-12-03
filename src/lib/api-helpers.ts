import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import { getSessionUser } from '@/lib/auth';
import { connectToDatabase, isDatabaseConfigured } from '@/lib/mongodb';
import { formatZodError } from '@/lib/serializers';
import type { AuthUser } from '@/types';

/**
 * Parses and validates a JSON request body using a Zod schema.
 */
export async function parseValidatedBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<
  | { ok: true; data: T }
  | { ok: false; response: NextResponse }
> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'صيغة الطلب غير صالحة (JSON غير صحيح).' },
        { status: 400 }
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Ensures the request has a valid session user and an active MongoDB connection.
 */
export async function requireAuthAndDb(): Promise<
  | { ok: true; user: AuthUser; userObjectId: mongoose.Types.ObjectId }
  | { ok: false; response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user || !mongoose.isValidObjectId(user.id)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'يرجى تسجيل الدخول للوصول إلى هذا المورد.' },
        { status: 401 }
      ),
    };
  }

  if (!isDatabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'قاعدة البيانات غير مهيأة حاليًا (MONGODB_URI مفقود).' },
        { status: 503 }
      ),
    };
  }

  try {
    await connectToDatabase();
  } catch (err) {
    console.error('[API DB Error]', err);
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'تعذر الاتصال بقاعدة البيانات مؤقتًا. حاول مرة أخرى.' },
        { status: 503 }
      ),
    };
  }

  return {
    ok: true,
    user,
    userObjectId: new mongoose.Types.ObjectId(user.id),
  };
}

/**
 * Parses an optional ISO date `since` query parameter for incremental sync.
 */
export function parseSinceQuery(
  sinceRaw: string | null
): { ok: true; sinceDate: Date | null } | { ok: false; response: NextResponse } {
  if (!sinceRaw) {
    return { ok: true, sinceDate: null };
  }

  const parsed = new Date(sinceRaw);
  if (Number.isNaN(parsed.getTime())) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'صيغة تاريخ التحديث (since) غير صالحة.' },
        { status: 400 }
      ),
    };
  }

  return { ok: true, sinceDate: parsed };
}

/**
 * Ensures MongoDB is configured and connected for public/auth routes.
 */
export async function requireDbOnly(): Promise<NextResponse | null> {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'قاعدة البيانات غير مهيأة حاليًا (MONGODB_URI مفقود).' },
      { status: 503 }
    );
  }

  try {
    await connectToDatabase();
    return null;
  } catch (err) {
    console.error('[API DB Error]', err);
    return NextResponse.json(
      { error: 'تعذر الاتصال بقاعدة البيانات مؤقتًا. حاول مرة أخرى.' },
      { status: 503 }
    );
  }
}

/**
 * Returns a safe JSON 500 response without leaking stack traces or secrets.
 */
export function internalServerError(context: string, err: unknown): NextResponse {
  console.error(`[${context}]`, err);
  return NextResponse.json(
    { error: 'حدث خطأ غير متوقع في الخادم. يرجى المحاولة لاحقًا.' },
    { status: 500 }
  );
}
