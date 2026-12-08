import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { resolveActiveTtsConfig } from '@/lib/audio/tts-providers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: 'يرجى تسجيل الدخول.' },
      { status: 401 }
    );
  }

  const config = resolveActiveTtsConfig();
  return NextResponse.json(
    {
      available: config.available,
      provider: config.provider,
      voices: config.voices,
    },
    { status: 200 }
  );
}
