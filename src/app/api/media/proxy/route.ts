import dns from 'node:dns/promises';
import net from 'node:net';
import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAllowedMediaMime, MAX_MEDIA_FILE_BYTES } from '@/lib/gridfs';

function isAllowedProxyMime(mime: string): boolean {
  const clean = mime.split(';')[0].trim().toLowerCase();
  return isAllowedMediaMime(clean) || clean.startsWith('audio/');
}

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIPv4(cleaned)) {
    return isPrivateOrReservedIpv4(cleaned);
  }
  if (net.isIPv6(cleaned)) {
    if (cleaned === '::1' || cleaned === '::') return true;
    if (cleaned.startsWith('::ffff:')) {
      return isPrivateOrReservedIpv4(cleaned.slice(7));
    }
    if (
      cleaned.startsWith('fc') ||
      cleaned.startsWith('fd') ||
      cleaned.startsWith('fe8') ||
      cleaned.startsWith('fe9') ||
      cleaned.startsWith('fea') ||
      cleaned.startsWith('feb')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('يُسمح فقط بروابط http أو https.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('لا يُسمح بالوصول إلى العناوين الداخلية.');
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new Error('لا يُسمح بالوصول إلى عناوين IP الخاصة.');
  }

  const resolved = await dns.lookup(host, { all: true });
  if (resolved.length === 0) {
    throw new Error('تعذر حل عنوان النطاق المطلوب.');
  }
  for (const record of resolved) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('العنوان المستهدف يشير إلى شبكة داخلية محظورة.');
    }
  }

  return parsed;
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: 'يرجى تسجيل الدخول لاستخدام وسيط الوسائط.' },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get('url')?.trim();
  if (!rawUrl) {
    return NextResponse.json({ error: 'معامل url مطلوب.' }, { status: 400 });
  }

  try {
    let targetUrl = await assertSafeExternalUrl(rawUrl);
    let response: Response | null = null;

    // Follow up to 3 redirects manually while validating each hop against SSRF
    for (let hop = 0; hop < 4; hop += 1) {
      response = await fetch(targetUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(20000),
        headers: {
          'User-Agent': 'ResearchVaultPWA/1.0',
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        const nextLocation = new URL(
          response.headers.get('location')!,
          targetUrl
        );
        targetUrl = await assertSafeExternalUrl(nextLocation.toString());
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      return NextResponse.json(
        { error: 'تعذر تحميل الملف من الرابط الخارجي.' },
        { status: 502 }
      );
    }

    const contentType = (response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();

    if (!isAllowedProxyMime(contentType)) {
      return NextResponse.json(
        { error: 'الرابط لا يشير إلى صورة أو ملف PDF أو ملف صوتي صالح.' },
        { status: 415 }
      );
    }

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > MAX_MEDIA_FILE_BYTES) {
      return NextResponse.json(
        { error: 'حجم الملف الخارجي يتجاوز الحد الأقصى (25MB).' },
        { status: 413 }
      );
    }

    if (!response.body) {
      return NextResponse.json(
        { error: 'استجابة الرابط الخارجي فارغة.' },
        { status: 502 }
      );
    }

    // Stream with hard runtime byte cap to guard against missing Content-Length
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_MEDIA_FILE_BYTES) {
        await reader.cancel();
        return NextResponse.json(
          { error: 'حجم الملف يتجاوز الحد الأقصى المسموح (25MB).' },
          { status: 413 }
        );
      }
      chunks.push(value);
    }

    const buffer = Buffer.concat(chunks);
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'تعذر جلب الملف عبر الوسيط.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
