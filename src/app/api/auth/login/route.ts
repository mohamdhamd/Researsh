import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { attachSessionCookie, signSessionToken } from '@/lib/auth';
import {
  internalServerError,
  parseValidatedBody,
  requireDbOnly,
} from '@/lib/api-helpers';
import { LoginSchema } from '@/lib/validators';
import { UserModel } from '@/models/User';
import type { AuthUser } from '@/types';

export async function POST(request: Request) {
  try {
    const dbError = await requireDbOnly();
    if (dbError) {
      return dbError;
    }

    const parsed = await parseValidatedBody(request, LoginSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const cleanId = parsed.data.identifier.trim().toLowerCase();
    const existing = await UserModel.findOne({
      $or: [{ username: cleanId }, { email: cleanId }],
    }).lean();

    if (!existing || !existing.passwordHash) {
      return NextResponse.json(
        { error: 'اسم المستخدم/البريد أو كلمة المرور غير صحيحة' },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(
      parsed.data.password,
      existing.passwordHash
    );
    if (!valid) {
      return NextResponse.json(
        { error: 'اسم المستخدم/البريد أو كلمة المرور غير صحيحة' },
        { status: 401 }
      );
    }

    const user: AuthUser = {
      id: String(existing._id),
      name: existing.name,
      ...(existing.username ? { username: existing.username } : {}),
      ...(existing.email ? { email: existing.email } : {}),
    };

    const token = await signSessionToken(user);
    const response = NextResponse.json({ user }, { status: 200 });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    return internalServerError('POST /api/auth/login', err);
  }
}
