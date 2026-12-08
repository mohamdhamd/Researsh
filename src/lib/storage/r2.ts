import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const R2_LIMITS = {
  maxImageBytes: 10 * 1024 * 1024, // 10MB
  maxPdfBytes: 50 * 1024 * 1024, // 50MB
  maxAudioBytes: 50 * 1024 * 1024, // 50MB
} as const;

const MIME_MAP: Record<
  string,
  { category: 'image' | 'pdf' | 'audio'; ext: string; maxBytes: number }
> = {
  'image/jpeg': {
    category: 'image',
    ext: 'jpg',
    maxBytes: R2_LIMITS.maxImageBytes,
  },
  'image/jpg': {
    category: 'image',
    ext: 'jpg',
    maxBytes: R2_LIMITS.maxImageBytes,
  },
  'image/png': {
    category: 'image',
    ext: 'png',
    maxBytes: R2_LIMITS.maxImageBytes,
  },
  'image/webp': {
    category: 'image',
    ext: 'webp',
    maxBytes: R2_LIMITS.maxImageBytes,
  },
  'image/gif': {
    category: 'image',
    ext: 'gif',
    maxBytes: R2_LIMITS.maxImageBytes,
  },
  'application/pdf': {
    category: 'pdf',
    ext: 'pdf',
    maxBytes: R2_LIMITS.maxPdfBytes,
  },
  'audio/mpeg': {
    category: 'audio',
    ext: 'mp3',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/mp3': {
    category: 'audio',
    ext: 'mp3',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/mp4': {
    category: 'audio',
    ext: 'm4a',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/x-m4a': {
    category: 'audio',
    ext: 'm4a',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/m4a': {
    category: 'audio',
    ext: 'm4a',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/aac': {
    category: 'audio',
    ext: 'aac',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/ogg': {
    category: 'audio',
    ext: 'ogg',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/wav': {
    category: 'audio',
    ext: 'wav',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
  'audio/webm': {
    category: 'audio',
    ext: 'weba',
    maxBytes: R2_LIMITS.maxAudioBytes,
  },
};

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET_NAME?.trim()
  );
}

export function getR2BucketName(): string {
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  if (!bucket) {
    throw new Error('R2_BUCKET_NAME غير مضبوط في متغيرات البيئة.');
  }
  return bucket;
}

declare global {
  var r2S3ClientCache: S3Client | undefined;
}

export function getR2Client(): S3Client {
  if (!isR2Configured()) {
    throw new Error('مفاتيح Cloudflare R2 غير مكتملة في متغيرات البيئة.');
  }

  if (global.r2S3ClientCache) {
    return global.r2S3ClientCache;
  }

  const accountId = process.env.R2_ACCOUNT_ID!.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID!.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY!.trim();

  // Disable automatic AWS SDK v3 CRC32 checksum headers so browser PUT presigned URLs work cleanly on R2
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  if (process.env.NODE_ENV !== 'production') {
    global.r2S3ClientCache = client;
  }

  return client;
}

export function validateR2UploadRequest(
  mimeType: string,
  sizeBytes: number
):
  | {
      ok: true;
      category: 'image' | 'pdf' | 'audio';
      ext: string;
      normalizedMime: string;
    }
  | { ok: false; status: 413 | 415; error: string } {
  const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
  const meta = MIME_MAP[cleanMime];
  if (!meta) {
    return {
      ok: false,
      status: 415,
      error:
        'نوع الملف غير مدعوم. يُسمح فقط بالصور أو ملفات PDF أو الملفات الصوتية.',
    };
  }

  if (sizeBytes <= 0 || sizeBytes > meta.maxBytes) {
    const limitMb = Math.round(meta.maxBytes / (1024 * 1024));
    return {
      ok: false,
      status: 413,
      error: `حجم الملف يتجاوز الحد المسموح (${limitMb}MB).`,
    };
  }

  return {
    ok: true,
    category: meta.category,
    ext: meta.ext,
    normalizedMime: cleanMime === 'audio/mp3' ? 'audio/mpeg' : cleanMime,
  };
}

export function buildUserObjectKey(
  userId: string,
  reportClientId: string,
  attachmentId: string,
  ext: string
): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeReport = reportClientId.replace(/[^a-zA-Z0-9_-]/g, '') || 'misc';
  const safeAtt = attachmentId.replace(/[^a-zA-Z0-9_-]/g, '') || `${Date.now()}`;
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
  return `users/${safeUser}/reports/${safeReport}/${safeAtt}.${safeExt}`;
}

export function assertKeyBelongsToUser(r2Key: string, userId: string): void {
  const expectedPrefix = `users/${userId}/`;
  if (
    !r2Key ||
    r2Key.includes('..') ||
    r2Key.includes('\\') ||
    !r2Key.startsWith(expectedPrefix)
  ) {
    const err = new Error('غير مصرح لك بالوصول إلى هذا الملف.');
    (err as Error & { status?: number }).status = 403;
    throw err;
  }
}

export async function createPresignedPutUrl(params: {
  r2Key: string;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: getR2BucketName(),
    Key: params.r2Key,
    ContentType: params.contentType,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 600,
  });
}

export async function createPresignedGetUrl(params: {
  r2Key: string;
  download?: boolean;
  fileName?: string;
  expiresInSeconds?: number;
}): Promise<{ url: string; expiresAt: string }> {
  const client = getR2Client();
  const expiresIn = params.expiresInSeconds ?? 900;

  let contentDisposition: string | undefined;
  if (params.download) {
    const safeName = (params.fileName || 'attachment').replace(/["\\r\n]+/g, '_');
    const encoded = encodeURIComponent(safeName);
    contentDisposition = `attachment; filename="download"; filename*=UTF-8''${encoded}`;
  }

  const command = new GetObjectCommand({
    Bucket: getR2BucketName(),
    Key: params.r2Key,
    ...(contentDisposition
      ? { ResponseContentDisposition: contentDisposition }
      : {}),
  });

  const url = await getSignedUrl(client, command, { expiresIn });
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
  return { url, expiresAt };
}

export async function deleteR2Object(r2Key: string): Promise<void> {
  const client = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: getR2BucketName(),
      Key: r2Key,
    })
  );
}
