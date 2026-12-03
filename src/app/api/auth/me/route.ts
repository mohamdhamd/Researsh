import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: 'الجلسة غير صالحة أو منتهية.' },
      { status: 401 }
    );
  }

  return NextResponse.json({ user }, { status: 200 });
}
