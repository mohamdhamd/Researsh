import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { attachSessionCookie, signSessionToken } from '@/lib/auth';
import {
  internalServerError,
  parseValidatedBody,
  requireDbOnly,
} from '@/lib/api-helpers';
import { SignupSchema } from '@/lib/validators';
import { ensureUserSparseIndexes, UserModel } from '@/models/User';
import type { AuthUser } from '@/types';

export async function POST(request: Request) {
  try {
    const dbError = await requireDbOnly();
    if (dbError) {
      return dbError;
    }

    await ensureUserSparseIndexes();

    const parsed = await parseValidatedBody(request, SignupSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const normalizedUsername = parsed.data.username.trim().toLowerCase();
    const normalizedEmail = parsed.data.email; // undefined if omitted/empty

    const existingUsername = await UserModel.findOne({
      username: normalizedUsername,
    })
      .select('_id')
      .lean();

    if (existingUsername) {
      return NextResponse.json(
        { error: 'اسم المستخدم ده مستخدم قبل كده، جرّب اسم تاني' },
        { status: 409 }
      );
    }

    if (normalizedEmail) {
      const existingEmail = await UserModel.findOne({
        email: normalizedEmail,
      })
        .select('_id')
        .lean();

      if (existingEmail) {
        return NextResponse.json(
          { error: 'البريد الإلكتروني ده مسجّل بالفعل' },
          { status: 409 }
        );
      }
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const displayName = parsed.data.name.trim() || normalizedUsername;

    const createPayload: {
      username: string;
      name: string;
      passwordHash: string;
      email?: string;
    } = {
      username: normalizedUsername,
      name: displayName,
      passwordHash,
    };

    // Never store empty string "" in email so sparse unique index stays clean
    if (normalizedEmail) {
      createPayload.email = normalizedEmail;
    }

    const created = await UserModel.create(createPayload);

    const user: AuthUser = {
      id: String(created._id),
      name: created.name,
      username: created.username,
      ...(created.email ? { email: created.email } : {}),
    };

    const token = await signSessionToken(user);
    const response = NextResponse.json({ user }, { status: 201 });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    const mongoErr = err as {
      code?: number;
      keyPattern?: Record<string, number>;
    };
    if (mongoErr?.code === 11000) {
      if (mongoErr.keyPattern?.username) {
        return NextResponse.json(
          { error: 'اسم المستخدم ده مستخدم قبل كده، جرّب اسم تاني' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: 'البريد الإلكتروني ده مسجّل بالفعل' },
        { status: 409 }
      );
    }
    return internalServerError('POST /api/auth/signup', err);
  }
}
