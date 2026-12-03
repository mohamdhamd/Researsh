import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { attachSessionCookie, signSessionToken } from '@/lib/auth';
import {
  internalServerError,
  parseValidatedBody,
  requireDbOnly,
} from '@/lib/api-helpers';
import { SignupSchema } from '@/lib/validators';
import { UserModel } from '@/models/User';
import type { AuthUser } from '@/types';

export async function POST(request: Request) {
  try {
    const dbError = await requireDbOnly();
    if (dbError) {
      return dbError;
    }

    const parsed = await parseValidatedBody(request, SignupSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const existing = await UserModel.findOne({ email: normalizedEmail })
      .select('_id')
      .lean();

    if (existing) {
      return NextResponse.json(
        { error: 'هذا البريد الإلكتروني مسجل بالفعل.' },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const created = await UserModel.create({
      name: parsed.data.name.trim(),
      email: normalizedEmail,
      passwordHash,
    });

    const user: AuthUser = {
      id: String(created._id),
      name: created.name,
      email: created.email,
    };

    const token = await signSessionToken(user);
    const response = NextResponse.json({ user }, { status: 201 });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    return internalServerError('POST /api/auth/signup', err);
  }
}
