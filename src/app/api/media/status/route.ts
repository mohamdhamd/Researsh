import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isR2Configured } from '@/lib/storage/r2';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: 'يرجى تسجيل الدخول.' },
      { status: 401 }
    );
  }

  return NextResponse.json(
    {
      r2Configured: isR2Configured(),
      maxPdfMb: 50,
      maxImageMb: 10,
      maxAudioMb: 50,
    },
    { status: 200 }
  );
}
