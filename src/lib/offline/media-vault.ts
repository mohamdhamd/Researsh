'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getOfflineDb, type MediaBlobRecord } from '@/lib/offline/db';
import { compressImageForVault } from '@/lib/offline/image-compress';
import type { AttachmentKind, ReportAttachmentItem } from '@/types';

export const MAX_CLIENT_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
export const MAX_CLIENT_PDF_BYTES = 50 * 1024 * 1024; // 50MB
export const MAX_CLIENT_AUDIO_BYTES = 50 * 1024 * 1024; // 50MB
export const MAX_CLIENT_FILE_BYTES = MAX_CLIENT_PDF_BYTES;

export interface R2MediaStatusInfo {
  checked: boolean;
  r2Configured: boolean;
  maxPdfMb: number;
  maxImageMb: number;
  maxAudioMb: number;
}

function createMediaUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function fetchMediaCloudStatus(): Promise<R2MediaStatusInfo> {
  try {
    const res = await fetch('/api/media/status', { cache: 'no-store' });
    if (!res.ok) {
      return {
        checked: true,
        r2Configured: false,
        maxPdfMb: 50,
        maxImageMb: 10,
        maxAudioMb: 50,
      };
    }
    const data = (await res.json()) as Partial<R2MediaStatusInfo>;
    return {
      checked: true,
      r2Configured: Boolean(data.r2Configured),
      maxPdfMb: data.maxPdfMb ?? 50,
      maxImageMb: data.maxImageMb ?? 10,
      maxAudioMb: data.maxAudioMb ?? 50,
    };
  } catch {
    return {
      checked: false,
      r2Configured: false,
      maxPdfMb: 50,
      maxImageMb: 10,
      maxAudioMb: 50,
    };
  }
}

export function useR2CloudStatus(isOnline: boolean): R2MediaStatusInfo {
  const [status, setStatus] = useState<R2MediaStatusInfo>({
    checked: false,
    r2Configured: false,
    maxPdfMb: 50,
    maxImageMb: 10,
    maxAudioMb: 50,
  });

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    void fetchMediaCloudStatus().then((res) => {
      if (active) setStatus(res);
    });
    return () => {
      active = false;
    };
  }, [isOnline]);

  return status;
}

export function useLiveReportMediaMap(
  userId: string | undefined,
  reportClientId: string
): Map<string, MediaBlobRecord> {
  const rows = useLiveQuery(async () => {
    if (!userId || !reportClientId) return [];
    return getOfflineDb()
      .mediaBlobs.where('reportClientId')
      .equals(reportClientId)
      .filter((r) => r.userId === userId)
      .toArray();
  }, [userId, reportClientId]);

  const map = new Map<string, MediaBlobRecord>();
  for (const row of rows ?? []) {
    map.set(row.attachmentId, row);
  }
  return map;
}

/**
 * Live storage metrics covering cached mediaBlobs + audioSegments + reportAudioFiles.
 */
export function useLocalStorageSummary(userId: string | undefined) {
  const [estimate, setEstimate] = useState<{
    usage?: number;
    quota?: number;
  } | null>(null);

  const stats = useLiveQuery(async () => {
    if (!userId) {
      return {
        totalBytes: 0,
        clearableBytes: 0,
        totalFiles: 0,
        pendingFiles: 0,
        localOnlyFiles: 0,
        audioCacheBytes: 0,
        audioSegmentsCount: 0,
      };
    }

    const db = getOfflineDb();
    const [mediaRows, audioSegRows, audioFileRows] = await Promise.all([
      db.mediaBlobs.where('userId').equals(userId).toArray(),
      db.audioSegments.where('userId').equals(userId).toArray(),
      db.reportAudioFiles.where('userId').equals(userId).toArray(),
    ]);

    let totalBytes = 0;
    let clearableBytes = 0;
    let pendingFiles = 0;
    let localOnlyFiles = 0;

    for (const item of mediaRows) {
      totalBytes += item.sizeBytes;
      if (item.uploadStatus === 'pending_upload') {
        pendingFiles += 1;
      } else if (item.uploadStatus === 'local_only') {
        localOnlyFiles += 1;
      } else {
        clearableBytes += item.sizeBytes;
      }
    }

    let audioCacheBytes = 0;
    for (const seg of audioSegRows) {
      audioCacheBytes += seg.sizeBytes;
      totalBytes += seg.sizeBytes;
    }
    for (const af of audioFileRows) {
      audioCacheBytes += af.sizeBytes;
      totalBytes += af.sizeBytes;
    }

    return {
      totalBytes,
      clearableBytes,
      totalFiles: mediaRows.length,
      pendingFiles,
      localOnlyFiles,
      audioCacheBytes,
      audioSegmentsCount: audioSegRows.length + audioFileRows.length,
    };
  }, [userId]);

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.estimate !== 'function'
    ) {
      return;
    }
    navigator.storage
      .estimate()
      .then((res) => setEstimate({ usage: res.usage, quota: res.quota }))
      .catch(() => {});
  }, [stats?.totalFiles, stats?.audioSegmentsCount]);

  return {
    ...(stats ?? {
      totalBytes: 0,
      clearableBytes: 0,
      totalFiles: 0,
      pendingFiles: 0,
      localOnlyFiles: 0,
      audioCacheBytes: 0,
      audioSegmentsCount: 0,
    }),
    browserUsageBytes: estimate?.usage,
    browserQuotaBytes: estimate?.quota,
  };
}

function detectFileMime(file: File): {
  kind: AttachmentKind;
  mimeType: string;
} | null {
  const lowerMime = file.type.toLowerCase();
  const lowerName = file.name.toLowerCase();

  if (lowerMime === 'application/pdf' || lowerName.endsWith('.pdf')) {
    return { kind: 'pdf', mimeType: 'application/pdf' };
  }
  if (lowerMime.startsWith('image/')) {
    return { kind: 'image', mimeType: lowerMime };
  }
  if (lowerMime.startsWith('audio/')) {
    return {
      kind: 'audio',
      mimeType: lowerMime === 'audio/mp3' ? 'audio/mpeg' : lowerMime,
    };
  }
  if (/\.(mp3|m4a|aac|ogg|wav|weba)$/.test(lowerName)) {
    const fallbackMime = lowerName.endsWith('.m4a')
      ? 'audio/mp4'
      : lowerName.endsWith('.ogg')
      ? 'audio/ogg'
      : lowerName.endsWith('.wav')
      ? 'audio/wav'
      : 'audio/mpeg';
    return { kind: 'audio', mimeType: fallbackMime };
  }
  return null;
}

/**
 * Prepares and saves an Image (compressed), PDF (up to 50MB), or Audio file (up to 50MB)
 * cleanly in IndexedDB (Dexie) as a native Blob immediately.
 */
export async function prepareLocalAttachmentFromFile(params: {
  userId: string;
  reportClientId: string;
  file: File;
  title?: string;
  caption?: string;
}): Promise<ReportAttachmentItem> {
  const { userId, reportClientId, file } = params;
  const detected = detectFileMime(file);
  if (!detected) {
    throw new Error(
      'نوع الملف غير مدعوم. اختر صورة أو ملف PDF أو ملف صوتي (MP3 / M4A / WAV).'
    );
  }

  if (detected.kind === 'image' && file.size > MAX_CLIENT_IMAGE_BYTES) {
    throw new Error('حجم الصورة يتجاوز الحد الأقصى المسموح (10MB).');
  }
  if (detected.kind === 'pdf' && file.size > MAX_CLIENT_PDF_BYTES) {
    throw new Error('حجم ملف الـ PDF يتجاوز الحد الأقصى المسموح (50MB).');
  }
  if (detected.kind === 'audio' && file.size > MAX_CLIENT_AUDIO_BYTES) {
    throw new Error('حجم الملف الصوتي يتجاوز الحد الأقصى المسموح (50MB).');
  }

  let storedBlob: Blob = file;
  let storedMime = detected.mimeType;
  let storedName =
    file.name ||
    (detected.kind === 'pdf'
      ? 'document.pdf'
      : detected.kind === 'audio'
      ? 'audio.mp3'
      : 'image.webp');
  let storedSize = file.size;

  if (detected.kind === 'image') {
    const compressed = await compressImageForVault(file);
    storedBlob = compressed.blob;
    storedMime = compressed.mimeType;
    storedName = compressed.fileName;
    storedSize = compressed.sizeBytes;
  }

  const attachmentId = createMediaUuid();
  const now = new Date().toISOString();

  await getOfflineDb().mediaBlobs.put({
    attachmentId,
    userId,
    reportClientId,
    blob: storedBlob,
    mimeType: storedMime,
    fileName: storedName,
    sizeBytes: storedSize,
    cachedAt: now,
    uploadStatus: 'pending_upload',
  });

  const fallbackTitle =
    params.title?.trim() || file.name.replace(/\.[^/.]+$/, '') || 'مرفق جديد';

  return {
    id: attachmentId,
    kind: detected.kind,
    title: fallbackTitle,
    caption: params.caption?.trim() ?? '',
    mimeType: storedMime,
    sizeBytes: storedSize,
    createdAt: now,
  };
}

/**
 * Performs browser-direct XHR PUT upload straight to Cloudflare R2 Presigned URL
 * with accurate real-time progress events (completely bypassing Vercel's 4.5MB limit).
 */
export async function uploadBlobToR2(params: {
  record: MediaBlobRecord;
  onProgress?: (pct: number) => void;
}): Promise<
  | {
      status: 'uploaded';
      r2Key: string;
      mimeType: string;
      sizeBytes: number;
    }
  | { status: 'unconfigured'; message: string }
> {
  const { record, onProgress } = params;

  const presignRes = await fetch('/api/media/presign-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reportClientId: record.reportClientId,
      attachmentId: record.attachmentId,
      fileName: record.fileName,
      mimeType: record.mimeType,
      sizeBytes: record.blob.size,
    }),
  });

  const presignData = (await presignRes.json().catch(() => ({}))) as {
    configured?: boolean;
    uploadUrl?: string;
    r2Key?: string;
    normalizedMime?: string;
    error?: string;
  };

  if (presignRes.status === 503 && presignData.configured === false) {
    return {
      status: 'unconfigured',
      message:
        presignData.error ||
        'محفوظ على جهازك فقط — أضف مفاتيح R2 للمزامنة السحابية',
    };
  }

  if (!presignRes.ok || !presignData.uploadUrl || !presignData.r2Key) {
    const err = new Error(
      presignData.error ?? 'تعذر الحصول على رابط الرفع إلى R2.'
    );
    (err as Error & { status?: number }).status = presignRes.status;
    throw err;
  }

  const contentType = presignData.normalizedMime || record.mimeType;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', presignData.uploadUrl!, true);
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        const err = new Error(
          `فشل الرفع المباشر إلى Cloudflare R2 (كود ${xhr.status}). تأكد من إعداد CORS للـ Bucket.`
        );
        (err as Error & { status?: number }).status = xhr.status;
        reject(err);
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'تعذر الاتصال بـ Cloudflare R2 أثناء الرفع. تحقق من الشبكة أو إعدادات CORS.'
        )
      );
    };

    xhr.send(record.blob);
  });

  return {
    status: 'uploaded',
    r2Key: presignData.r2Key,
    mimeType: contentType,
    sizeBytes: record.blob.size,
  };
}

async function attachR2KeyToLocalReport(params: {
  userId: string;
  reportClientId: string;
  attachmentId: string;
  r2Key: string;
  mimeType: string;
  sizeBytes: number;
}) {
  const db = getOfflineDb();
  await db.transaction('rw', db.reports, db.syncQueue, async () => {
    const ownerReport = await db.reports.get(params.reportClientId);
    if (!ownerReport || ownerReport.isDeleted) return;

    const now = new Date().toISOString();
    const nextAttachments = (ownerReport.attachments ?? []).map((att) =>
      att.id === params.attachmentId
        ? {
            ...att,
            r2Key: params.r2Key,
            mimeType: params.mimeType,
            sizeBytes: params.sizeBytes,
          }
        : att
    );

    const baseUpdatedAt =
      ownerReport.syncStatus === 'synced'
        ? ownerReport.updatedAt
        : ownerReport.baseUpdatedAt;

    const updatedReport = {
      ...ownerReport,
      attachments: nextAttachments,
      version: ownerReport.version + 1,
      updatedAt: now,
      syncStatus: 'pending' as const,
      baseUpdatedAt,
    };
    await db.reports.put(updatedReport);

    const existingQueue = await db.syncQueue
      .where('clientId')
      .equals(ownerReport.clientId)
      .filter((q) => q.userId === params.userId && q.entityType === 'report')
      .first();

    const fullPayload = {
      folderId: updatedReport.folderId,
      title: updatedReport.title,
      summary: updatedReport.summary,
      tags: updatedReport.tags,
      status: updatedReport.status,
      contentJson: updatedReport.contentJson,
      plainText: updatedReport.plainText,
      references: updatedReport.references,
      notes: updatedReport.notes,
      attachments: updatedReport.attachments,
      baseUpdatedAt,
    };

    if (existingQueue && typeof existingQueue.id === 'number') {
      await db.syncQueue.update(existingQueue.id, {
        operation: 'upsert',
        payload: fullPayload,
        createdAt: now,
        lastError: null,
      });
    } else {
      await db.syncQueue.add({
        userId: params.userId,
        entityType: 'report',
        clientId: ownerReport.clientId,
        operation: 'upsert',
        payload: fullPayload,
        createdAt: now,
        retryCount: 0,
        lastError: null,
      });
    }
  });
}

/**
 * Attempts immediate R2 upload for a newly attached file with live progress reporting.
 * Gracefully leaves as `local_only` if R2 is not configured yet.
 */
export async function syncSingleAttachmentToR2(params: {
  userId: string;
  attachment: ReportAttachmentItem;
  onProgress?: (pct: number) => void;
}): Promise<{
  uploaded: boolean;
  r2Key?: string;
  unconfigured?: boolean;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { uploaded: false };
  }

  const db = getOfflineDb();
  const record = await db.mediaBlobs.get(params.attachment.id);
  if (!record) return { uploaded: false };

  const res = await uploadBlobToR2({
    record,
    onProgress: params.onProgress,
  });

  if (res.status === 'unconfigured') {
    await db.mediaBlobs.update(record.attachmentId, {
      uploadStatus: 'local_only',
    });
    return { uploaded: false, unconfigured: true };
  }

  await db.mediaBlobs.update(record.attachmentId, {
    uploadStatus: 'synced',
    r2Key: res.r2Key,
  });
  return { uploaded: true, r2Key: res.r2Key };
}

/**
 * Flushes pending (and local_only if R2 is now active) blobs directly to Cloudflare R2
 * before report metadata sync runs.
 */
export async function flushPendingMediaUploads(
  userId: string
): Promise<{ ok: boolean; unauthorized?: boolean }> {
  if (typeof window === 'undefined') return { ok: true };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false };
  }

  const db = getOfflineDb();
  const candidates = await db.mediaBlobs
    .where('userId')
    .equals(userId)
    .filter(
      (b) =>
        (b.uploadStatus === 'pending_upload' ||
          b.uploadStatus === 'local_only') &&
        !b.r2Key
    )
    .toArray();

  if (candidates.length === 0) return { ok: true };

  const cloudStatus = await fetchMediaCloudStatus();
  if (!cloudStatus.r2Configured) {
    // Gracefully mark pending blobs as local_only when R2 keys are absent
    for (const item of candidates) {
      if (item.uploadStatus === 'pending_upload') {
        await db.mediaBlobs.update(item.attachmentId, {
          uploadStatus: 'local_only',
        });
      }
    }
    return { ok: true };
  }

  for (const record of candidates) {
    try {
      const result = await uploadBlobToR2({ record });
      if (result.status === 'unconfigured') {
        await db.mediaBlobs.update(record.attachmentId, {
          uploadStatus: 'local_only',
        });
        continue;
      }

      await db.mediaBlobs.update(record.attachmentId, {
        uploadStatus: 'synced',
        r2Key: result.r2Key,
      });

      await attachR2KeyToLocalReport({
        userId,
        reportClientId: record.reportClientId,
        attachmentId: record.attachmentId,
        r2Key: result.r2Key,
        mimeType: result.mimeType,
        sizeBytes: result.sizeBytes,
      });
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        return { ok: false, unauthorized: true };
      }
      return { ok: false };
    }
  }

  return { ok: true };
}

/**
 * Resolves a short-lived signed GET URL for R2 objects, or legacy GridFS/Proxy URL.
 */
export async function resolveCloudDownloadUrl(
  attachment: ReportAttachmentItem,
  options?: { download?: boolean }
): Promise<string | null> {
  if (attachment.r2Key) {
    const qs = new URLSearchParams({
      key: attachment.r2Key,
      download: options?.download ? '1' : '0',
      name: attachment.title,
    });
    const res = await fetch(`/api/media/presign-download?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    if (!res.ok || !data.url) {
      throw new Error(data.error ?? 'تعذر تجهيز رابط التحميل من Cloudflare R2.');
    }
    return data.url;
  }

  if (attachment.fileId) {
    return `/api/media/${encodeURIComponent(attachment.fileId)}${
      options?.download ? '?download=1' : ''
    }`;
  }

  if (attachment.externalUrl) {
    return `/api/media/proxy?url=${encodeURIComponent(attachment.externalUrl)}`;
  }

  return null;
}

/**
 * Fetches an uploaded R2/GridFS file or external link (via SSRF-safe proxy)
 * and stores its native Blob cleanly inside IndexedDB (`mediaBlobs`).
 */
export async function cacheAttachmentForOffline(params: {
  userId: string;
  reportClientId: string;
  attachment: ReportAttachmentItem;
  onProgress?: (pct: number) => void;
}): Promise<MediaBlobRecord> {
  const { userId, reportClientId, attachment, onProgress } = params;

  const sourceUrl = await resolveCloudDownloadUrl(attachment, {
    download: false,
  });
  if (!sourceUrl) {
    throw new Error('لا يوجد مصدر سحابي أو رابط خارجي لهذا المرفق.');
  }

  const response = await fetch(sourceUrl, { cache: 'no-store' });
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(errBody.error ?? 'تعذر تحميل الملف للتخزين المحلي.');
  }

  const totalBytes = Number(response.headers.get('content-length') || 0);
  const contentType = (
    response.headers.get('content-type') ||
    attachment.mimeType ||
    (attachment.kind === 'pdf' || attachment.kind === 'pdf_link'
      ? 'application/pdf'
      : attachment.kind === 'audio'
      ? 'audio/mpeg'
      : 'image/jpeg')
  )
    .split(';')[0]
    .trim();

  let blob: Blob;
  if (response.body && totalBytes > 0) {
    const reader = response.body.getReader();
    const parts: BlobPart[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      received += value.byteLength;
      parts.push(new Uint8Array(value));
      onProgress?.(Math.min(99, Math.round((received / totalBytes) * 100)));
    }
    blob = new Blob(parts, { type: contentType });
  } else {
    blob = await response.blob();
  }

  onProgress?.(100);

  const ext =
    contentType === 'application/pdf'
      ? 'pdf'
      : contentType === 'audio/mpeg'
      ? 'mp3'
      : contentType.split('/')[1] || 'bin';
  const cleanName = `${attachment.title.replace(/[^\w\u0600-\u06FF.-]+/g, '_')}.${ext}`;

  const record: MediaBlobRecord = {
    attachmentId: attachment.id,
    userId,
    reportClientId,
    r2Key: attachment.r2Key,
    blob,
    mimeType: contentType,
    fileName: cleanName,
    sizeBytes: blob.size,
    cachedAt: new Date().toISOString(),
    uploadStatus:
      attachment.r2Key || attachment.fileId ? 'synced' : 'external_cached',
  };

  await getOfflineDb().mediaBlobs.put(record);
  return record;
}

export async function resolveAttachmentBlob(
  attachmentId: string
): Promise<MediaBlobRecord | null> {
  if (typeof window === 'undefined') return null;
  const rec = await getOfflineDb().mediaBlobs.get(attachmentId);
  return rec ?? null;
}

/**
 * Triggers native browser file download from cached IndexedDB Blob (offline) or R2/GridFS/Proxy (online).
 */
export async function downloadAttachmentToDevice(
  userId: string,
  reportClientId: string,
  attachment: ReportAttachmentItem
): Promise<void> {
  const cached = await resolveAttachmentBlob(attachment.id);
  let targetBlob = cached?.blob;
  let fileName = cached?.fileName ?? `${attachment.title}`;

  if (!targetBlob) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error(
        'الملف غير محفوظ محليًا — اتصل بالإنترنت واضغط «حفظ للأوفلاين» أولًا.'
      );
    }

    if (attachment.r2Key || attachment.fileId) {
      const signedUrl = await resolveCloudDownloadUrl(attachment, {
        download: true,
      });
      if (signedUrl) {
        const a = document.createElement('a');
        a.href = signedUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
    }

    const cachedNow = await cacheAttachmentForOffline({
      userId,
      reportClientId,
      attachment,
    });
    targetBlob = cachedNow.blob;
    fileName = cachedNow.fileName;
  }

  const objectUrl = URL.createObjectURL(targetBlob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
  }
}

/**
 * Safely evicts synced/external cached blobs to free device storage without ever touching
 * `pending_upload` or `local_only` files.
 */
export async function clearSyncedMediaCache(userId: string): Promise<number> {
  if (typeof window === 'undefined') return 0;
  const db = getOfflineDb();
  const clearableIds = await db.mediaBlobs
    .where('userId')
    .equals(userId)
    .filter(
      (b) =>
        b.uploadStatus !== 'pending_upload' && b.uploadStatus !== 'local_only'
    )
    .primaryKeys();

  if (clearableIds.length > 0) {
    await db.mediaBlobs.bulkDelete(clearableIds);
  }
  return clearableIds.length;
}
