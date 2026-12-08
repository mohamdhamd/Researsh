export type TtsProviderId = 'azure' | 'openai' | 'gemini';

export interface TtsVoiceOption {
  id: string;
  label: string;
  provider: TtsProviderId;
}

export const AZURE_EGYPTIAN_VOICES: TtsVoiceOption[] = [
  {
    id: 'ar-EG-ShakirNeural',
    label: 'شاكر — مصري طبيعي (رجالي)',
    provider: 'azure',
  },
  {
    id: 'ar-EG-SalmaNeural',
    label: 'سلمى — مصري طبيعي (نسائي)',
    provider: 'azure',
  },
];

export const OPENAI_TTS_VOICES: TtsVoiceOption[] = [
  { id: 'onyx', label: 'Onyx — صوت عميق', provider: 'openai' },
  { id: 'nova', label: 'Nova — صوت واضح', provider: 'openai' },
  { id: 'alloy', label: 'Alloy — صوت متوازن', provider: 'openai' },
];

export const GEMINI_TTS_VOICES: TtsVoiceOption[] = [
  { id: 'Aoede', label: 'Aoede — طبيعي', provider: 'gemini' },
  { id: 'Charon', label: 'Charon — هادئ', provider: 'gemini' },
  { id: 'Kore', label: 'Kore — مشرق', provider: 'gemini' },
];

export function resolveActiveTtsConfig(): {
  available: boolean;
  provider: TtsProviderId | null;
  voices: TtsVoiceOption[];
} {
  const explicit = process.env.TTS_PROVIDER?.trim().toLowerCase();
  const hasAzure = Boolean(
    process.env.AZURE_SPEECH_KEY?.trim() &&
      process.env.AZURE_SPEECH_REGION?.trim()
  );
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());

  const providerOrder: TtsProviderId[] =
    explicit === 'openai'
      ? ['openai', 'azure', 'gemini']
      : explicit === 'gemini'
      ? ['gemini', 'azure', 'openai']
      : ['azure', 'openai', 'gemini'];

  for (const cand of providerOrder) {
    if (cand === 'azure' && hasAzure) {
      return {
        available: true,
        provider: 'azure',
        voices: AZURE_EGYPTIAN_VOICES,
      };
    }
    if (cand === 'openai' && hasOpenAi) {
      return {
        available: true,
        provider: 'openai',
        voices: OPENAI_TTS_VOICES,
      };
    }
    if (cand === 'gemini' && hasGemini) {
      return {
        available: true,
        provider: 'gemini',
        voices: GEMINI_TTS_VOICES,
      };
    }
  }

  return {
    available: false,
    provider: null,
    voices: AZURE_EGYPTIAN_VOICES,
  };
}

function escapeXml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function pcmToWavBuffer(
  pcmBytes: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBytes.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBytes.length, 40);

  return Buffer.concat([header, pcmBytes]);
}

export async function synthesizeTtsAudio(params: {
  text: string;
  voice?: string;
  rate?: number;
}): Promise<{ buffer: Buffer; mimeType: string; provider: TtsProviderId }> {
  const active = resolveActiveTtsConfig();
  if (!active.available || !active.provider) {
    throw new Error(
      'لم يتم تفعيل مفتاح الصوت الذكي على السيرفر بعد — يمكنك استخدام الاستماع الفوري أو رفع ملف صوتي.'
    );
  }

  const rate = Math.max(0.5, Math.min(2, params.rate ?? 1));

  if (active.provider === 'azure') {
    const key = process.env.AZURE_SPEECH_KEY!.trim();
    const region = process.env.AZURE_SPEECH_REGION!.trim();
    const allowedIds = new Set(AZURE_EGYPTIAN_VOICES.map((v) => v.id));
    const voiceName =
      params.voice && allowedIds.has(params.voice)
        ? params.voice
        : 'ar-EG-ShakirNeural';

    const pctDelta = Math.round((rate - 1) * 100);
    const rateAttr = `${pctDelta >= 0 ? '+' : ''}${pctDelta}%`;
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ar-EG"><voice name="${voiceName}"><prosody rate="${rateAttr}">${escapeXml(params.text)}</prosody></voice></speak>`;

    const res = await fetch(
      `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-16khz-64kbitrate-mono-mp3',
          'User-Agent': 'ResearchVaultPWA',
        },
        body: ssml,
        signal: AbortSignal.timeout(25000),
      }
    );

    if (!res.ok) {
      const msg = await res.text().catch(() => '');
      throw new Error(`فشل محرك Azure TTS (${res.status}): ${msg.slice(0, 120)}`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    return { buffer: buf, mimeType: 'audio/mpeg', provider: 'azure' };
  }

  if (active.provider === 'openai') {
    const key = process.env.OPENAI_API_KEY!.trim();
    const allowedIds = new Set(OPENAI_TTS_VOICES.map((v) => v.id));
    const voice =
      params.voice && allowedIds.has(params.voice) ? params.voice : 'onyx';

    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini-tts',
        input: params.text,
        voice,
        speed: rate,
        response_format: 'mp3',
        instructions:
          'اقرأ النص بوضوح وبطلاقة بالعامية المصرية الطبيعية مع نطق المصطلحات الإنجليزية بدقة.',
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`فشل OpenAI TTS (${res.status}): ${errText.slice(0, 120)}`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    return { buffer: buf, mimeType: 'audio/mpeg', provider: 'openai' };
  }

  // Gemini TTS fallback
  const geminiKey = process.env.GEMINI_API_KEY!.trim();
  const allowedGemini = new Set(GEMINI_TTS_VOICES.map((v) => v.id));
  const voiceName =
    params.voice && allowedGemini.has(params.voice) ? params.voice : 'Aoede';

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Read the following Arabic/bilingual research text clearly in natural Egyptian Arabic pronunciation:\n${params.text}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(30000),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`فشل Gemini TTS (${res.status}): ${errText.slice(0, 120)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };
  const inline = json.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) {
    throw new Error('لم يُرجع Gemini TTS بيانات صوتية.');
  }

  const rawBuf = Buffer.from(inline.data, 'base64');
  const mime = (inline.mimeType || 'audio/L16').toLowerCase();
  if (mime.includes('mpeg') || mime.includes('mp3')) {
    return { buffer: rawBuf, mimeType: 'audio/mpeg', provider: 'gemini' };
  }
  if (mime.includes('wav')) {
    return { buffer: rawBuf, mimeType: 'audio/wav', provider: 'gemini' };
  }
  return {
    buffer: pcmToWavBuffer(rawBuf),
    mimeType: 'audio/wav',
    provider: 'gemini',
  };
}
