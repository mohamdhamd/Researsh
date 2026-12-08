import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/auth';
import {
  resolveActiveTtsConfig,
  synthesizeTtsAudio,
} from '@/lib/audio/tts-providers';
import { formatZodError } from '@/lib/serializers';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const TtsRequestSchema = z.object({
  text: z
    .string({ error: 'النص المراد قراءته مطلوب' })
    .trim()
    .min(1, 'النص فارغ')
    .max(5000, 'طول النص يتجاوز الحد الأقصى للمقطع الواحد (5000 حرف)'),
  voice: z.string().trim().max(80).optional(),
  rate: z.number().min(0.5).max(2).optional(),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: 'يرجى تسجيل الدخول لاستخدام محرك الصوت.' },
      { status: 401 }
    );
  }

  const config = resolveActiveTtsConfig();
  if (!config.available) {
    return NextResponse.json(
      {
        configured: false,
        error:
          'لم يتم تفعيل مفتاح الصوت الذكي على السيرفر بعد — يمكنك استخدام الاستماع الفوري أو رفع ملف صوتي.',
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

  const parsed = TtsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  try {
    const result = await synthesizeTtsAudio({
      text: parsed.data.text,
      voice: parsed.data.voice,
      rate: parsed.data.rate,
    });

    return new Response(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        'Content-Type': result.mimeType,
        'Content-Length': String(result.buffer.byteLength),
        'Cache-Control': 'private, no-store',
        'X-TTS-Provider': result.provider,
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'تعذر توليد المقطع الصوتي.';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
