import { NextResponse } from 'next/server';
import { attachSessionCookie, signSessionToken } from '@/lib/auth';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { UpdateProfileSchema } from '@/lib/validators';
import { ensureUserSparseIndexes, UserModel } from '@/models/User';
import type { AuthUser } from '@/types';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    await ensureUserSparseIndexes();

    const parsed = await parseValidatedBody(request, UpdateProfileSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const currentUser = await UserModel.findById(auth.userObjectId);
    if (!currentUser) {
      return NextResponse.json(
        { error: 'الحساب غير موجود.' },
        { status: 404 }
      );
    }

    if (
      parsed.data.username &&
      parsed.data.username !== currentUser.username
    ) {
      const takenUsername = await UserModel.findOne({
        username: parsed.data.username,
        _id: { $ne: currentUser._id },
      })
        .select('_id')
        .lean();

      if (takenUsername) {
        return NextResponse.json(
          { error: 'اسم المستخدم ده مستخدم قبل كده، جرّب اسم تاني' },
          { status: 409 }
        );
      }
      currentUser.username = parsed.data.username;
    }

    if (parsed.data.email !== undefined) {
      if (parsed.data.email === null) {
        if (!currentUser.username) {
          return NextResponse.json(
            {
              error:
                'يجب تعيين اسم مستخدم (username) أولًا قبل إزالة البريد الإلكتروني.',
            },
            { status: 400 }
          );
        }
        currentUser.set('email', undefined);
      } else if (parsed.data.email !== currentUser.email) {
        const takenEmail = await UserModel.findOne({
          email: parsed.data.email,
          _id: { $ne: currentUser._id },
        })
          .select('_id')
          .lean();

        if (takenEmail) {
          return NextResponse.json(
            { error: 'البريد الإلكتروني ده مسجّل بالفعل' },
            { status: 409 }
          );
        }
        currentUser.email = parsed.data.email;
      }
    }

    if (parsed.data.name) {
      currentUser.name = parsed.data.name;
    }

    await currentUser.save();

    const safeUser: AuthUser = {
      id: String(currentUser._id),
      name: currentUser.name,
      ...(currentUser.username ? { username: currentUser.username } : {}),
      ...(currentUser.email ? { email: currentUser.email } : {}),
    };

    const token = await signSessionToken(safeUser);
    const response = NextResponse.json({ user: safeUser }, { status: 200 });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    return internalServerError('PATCH /api/auth/profile', err);
  }
}
