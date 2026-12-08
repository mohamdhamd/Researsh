import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import type { NextResponse } from 'next/server';
import type { AuthUser } from '@/types';

export const SESSION_COOKIE_NAME = 'research_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 يومًا

function getJwtSecretKey(): Uint8Array {
  const raw = process.env.JWT_SECRET?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('لم يتم ضبط متغير البيئة JWT_SECRET لتوقيع الجلسات.');
    }
    return new TextEncoder().encode(
      'dev-only-research-pwa-secret-change-in-production'
    );
  }
  return new TextEncoder().encode(raw);
}

export async function signSessionToken(user: AuthUser): Promise<string> {
  return new SignJWT({
    name: user.name,
    ...(user.username ? { username: user.username } : {}),
    ...(user.email ? { email: user.email } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(getJwtSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    if (!payload.sub) {
      return null;
    }

    const username =
      typeof payload.username === 'string' && payload.username
        ? payload.username
        : undefined;
    const email =
      typeof payload.email === 'string' && payload.email
        ? payload.email
        : undefined;

    if (!username && !email) {
      return null;
    }

    const fallbackName = username || email || 'باحث';
    const name =
      typeof payload.name === 'string' && payload.name
        ? payload.name
        : fallbackName;

    return {
      id: payload.sub,
      name,
      username,
      email,
    };
  } catch {
    return null;
  }
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<AuthUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifySessionToken(token);
  } catch {
    return null;
  }
}
