'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getOfflineDb, type MediaBlobRecord } from '@/lib/offline/db';
import { compressImageForVault } from '@/lib/offline/image-compress';
import type { AttachmentKind, ReportAttachmentItem } from '@/types';

const DIRECT_UPLOAD_CAP = 3 * 1024 * 1024; // 3MB
const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2MB per Vercel-safe chunk
export const MAX_CLIENT_FILE_BYTES = 25 * 1024 * 1024; // 25MB

function createMediaUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Formats byte count into a human-friendly Arabic/numeric string.
 */
export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * React hook returning a live lookup map of cached/pending blobs for a report.
 */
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
 * React hook returning local IndexedDB media cache metrics + device storage quota estimate.
 */
export function useLocalStorageSummary(userId: string | undefined) {
  const [estimate, setEstimate] = useState<{
    usage?: number;
    quota?: number;
  } | null>(null);

  const mediaStats = useLiveQuery(async () => {
    if (!userId) {
      return { totalBytes: 0, clearableBytes: 0, totalFiles: 0, pendingFiles: 0 };
    }
    const all = await getOfflineDb()
      .mediaBlobs.where('userId')
      .equals(userId)
      .toArray();

    let totalBytes = 0;
    let clearableBytes = 0;
    let pendingFiles = 0;

    for (const item of all) {
      totalBytes += item.sizeBytes;
      if (item.uploadStatus === 'pending_upload') {
        pendingFiles += 1;
      } else {
        clearableBytes += item.sizeBytes;
      }
    }

    return {
      totalBytes,
      clearableBytes,
      totalFiles: all.length,
      pendingFiles,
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
  }, [mediaStats?.totalFiles]);

  return {
    ...(mediaStats ?? {
      totalBytes: 0,
      clearableBytes: 0,
      totalFiles: 0,
      pendingFiles: 0,
    }),
    browserUsageBytes: estimate?.usage,
    browserQuotaBytes: estimate?.quota,
  };
}

/**
 * Saves an uploaded image (compressed) or PDF as a native Blob into Dexie.js
 * and returns attachment metadata ready to append to the Report.
 */
export async function prepareLocalAttachmentFromFile(params: {
  userId: string;
  reportClientId: string;
  file: File;
  title?: string;
  caption?: string;
}): Promise<ReportAttachmentItem> {
  const { userId, reportClientId, file } = params;
  const isPdf =
    file.type.toLowerCase() === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.toLowerCase().startsWith('image/');

  if (!isPdf && !isImage) {
    throw new Error('نوع الملف غير مدعوم. اختر صورة أو ملف PDF.');
  }

  if (file.size > MAX_CLIENT_FILE_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح (25MB).');
  }

  let storedBlob: Blob = file;
  let storedMime = isPdf ? 'application/pdf' : file.type.toLowerCase();
  let storedName = file.name || (isPdf ? 'document.pdf' : 'image.webp');
  let storedSize = file.size;

  if (isImage) {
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

  const kind: AttachmentKind = isPdf ? 'pdf' : 'image';
  const fallbackTitle =
    params.title?.trim() || file.name.replace(/\.[^/.]+$/, '') || 'مرفق جديد';

  return {
    id: attachmentId,
    kind,
    title: fallbackTitle,
    caption: params.caption?.trim() ?? '',
    mimeType: storedMime,
    sizeBytes: storedSize,
    createdAt: now,
  };
}

/**
 * Uploads a single Blob cleanly to MongoDB GridFS (direct <= 3MB, or 2MB chunks > 3MB).
 */
export async function uploadMediaBlobToGridFS(params: {
  record: MediaBlobRecord;
  onProgress?: (pct: number) => void;
}): Promise<{ fileId: string; mimeType: string; sizeBytes: number }> {
  const { record, onProgress } = params;

  if (record.blob.size <= DIRECT_UPLOAD_CAP) {
    const formData = new FormData();
    formData.append(
      'file',
      new File([record.blob], record.fileName, { type: record.mimeType })
    );
    formData.append('attachmentId', record.attachmentId);
    formData.append('reportClientId', record.reportClientId);

    const res = await fetch('/api/media/upload', {
      method: 'POST',
      body: formData,
    });
    const data = (await res.json().catch(() => ({}))) as {
      fileId?: string;
      mimeType?: string;
      sizeBytes?: number;
      error?: string;
    };

    if (!res.ok || !data.fileId) {
      const err = new Error(data.error ?? 'تعذر رفع الملف إلى الخادم.');
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }

    onProgress?.(100);
    return {
      fileId: data.fileId,
      mimeType: data.mimeType ?? record.mimeType,
      sizeBytes: data.sizeBytes ?? record.sizeBytes,
    };
  }

  // Chunked upload flow for larger PDFs (> 3MB, safe under Vercel 4.5MB body cap)
  const uploadId = createMediaUuid();
  const totalChunks = Math.ceil(record.blob.size / CHUNK_SIZE_BYTES);

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
    const start = chunkIndex * CHUNK_SIZE_BYTES;
    const end = Math.min(record.blob.size, start + CHUNK_SIZE_BYTES);
    const slice = record.blob.slice(start, end, record.mimeType);

    const chunkForm = new FormData();
    chunkForm.append('uploadId', uploadId);
    chunkForm.append('chunkIndex', String(chunkIndex));
    chunkForm.append('totalChunks', String(totalChunks));
    chunkForm.append('fileName', record.fileName);
    chunkForm.append('mimeType', record.mimeType);
    chunkForm.append('chunk', slice);

    const chunkRes = await fetch('/api/media/upload-chunk', {
      method: 'POST',
      body: chunkForm,
    });
    const chunkData = (await chunkRes.json().catch(() => ({}))) as {
      error?: string;
    };
    if (!chunkRes.ok) {
      const err = new Error(chunkData.error ?? 'فشل رفع جزء من الملف.');
      (err as Error & { status?: number }).status = chunkRes.status;
      throw err;
    }

    onProgress?.(Math.round(((chunkIndex + 1) / totalChunks) * 90));
  }

  const completeRes = await fetch('/api/media/upload-complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uploadId,
      totalChunks,
      fileName: record.fileName,
      mimeType: record.mimeType,
      attachmentId: record.attachmentId,
      reportClientId: record.reportClientId,
    }),
  });
  const completeData = (await completeRes.json().catch(() => ({}))) as {
    fileId?: string;
    mimeType?: string;
    sizeBytes?: number;
    error?: string;
  };

  if (!completeRes.ok || !completeData.fileId) {
    const err = new Error(completeData.error ?? 'فشل تجميع الملف على الخادم.');
    (err as Error & { status?: number }).status = completeRes.status;
    throw err;
  }

  onProgress?.(100);
  return {
    fileId: completeData.fileId,
    mimeType: completeData.mimeType ?? record.mimeType,
    sizeBytes: completeData.sizeBytes ?? record.sizeBytes,
  };
}

/**
 * Flushes all `pending_upload` blobs in IndexedDB up to GridFS and patches their `fileId`
 * onto their owning local Report records before report metadata sync pushes to MongoDB.
 */
export async function flushPendingMediaUploads(
  userId: string
): Promise<{ ok: boolean; unauthorized?: boolean }> {
  if (typeof window === 'undefined') return { ok: true };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false };
  }

  const db = getOfflineDb();
  const pending = await db.mediaBlobs
    .where('userId')
    .equals(userId)
    .filter((b) => b.uploadStatus === 'pending_upload')
    .toArray();

  for (const record of pending) {
    try {
      const uploaded = await uploadMediaBlobToGridFS({ record });
      await db.mediaBlobs.update(record.attachmentId, {
        uploadStatus: 'synced',
      });

      await db.transaction('rw', db.reports, db.syncQueue, async () => {
        const ownerReport = await db.reports.get(record.reportClientId);
        if (!ownerReport || ownerReport.isDeleted) return;

        const now = new Date().toISOString();
        const nextAttachments = (ownerReport.attachments ?? []).map((att) =>
          att.id === record.attachmentId
            ? {
                ...att,
                fileId: uploaded.fileId,
                mimeType: uploaded.mimeType,
                sizeBytes: uploaded.sizeBytes,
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
          .filter((q) => q.userId === userId && q.entityType === 'report')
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
            userId,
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
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        return { ok: false, unauthorized: true };
      }
      // Keep blob as pending_upload cleanly so sync retries later
      return { ok: false };
    }
  }

  return { ok: true };
}

/**
 * Fetches an uploaded GridFS file or external link (via SSRF-safe proxy) and caches its native Blob in IndexedDB.
 */
export async function cacheAttachmentForOffline(params: {
  userId: string;
  reportClientId: string;
  attachment: ReportAttachmentItem;
  onProgress?: (pct: number) => void;
}): Promise<MediaBlobRecord> {
  const { userId, reportClientId, attachment, onProgress } = params;

  const sourceUrl = attachment.fileId
    ? `/api/media/${encodeURIComponent(attachment.fileId)}`
    : attachment.externalUrl
    ? `/api/media/proxy?url=${encodeURIComponent(attachment.externalUrl)}`
    : null;

  if (!sourceUrl) {
    throw new Error('لا يوجد رابط أو ملف خادم لهذا المرفق.');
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
      : contentType.split('/')[1] || 'bin';
  const cleanName = `${attachment.title.replace(/[^\w\u0600-\u06FF.-]+/g, '_')}.${ext}`;

  const record: MediaBlobRecord = {
    attachmentId: attachment.id,
    userId,
    reportClientId,
    blob,
    mimeType: contentType,
    fileName: cleanName,
    sizeBytes: blob.size,
    cachedAt: new Date().toISOString(),
    uploadStatus: attachment.fileId ? 'synced' : 'external_cached',
  };

  await getOfflineDb().mediaBlobs.put(record);
  return record;
}

/**
 * Resolves the best URL or Blob source for an attachment (IndexedDB Blob first -> Server/Proxy fallback).
 */
export async function resolveAttachmentBlob(
  attachmentId: string
): Promise<MediaBlobRecord | null> {
  if (typeof window === 'undefined') return null;
  const rec = await getOfflineDb().mediaBlobs.get(attachmentId);
  return rec ?? null;
}

/**
 * Triggers native browser file download from cached IndexedDB Blob (offline) or GridFS/Proxy (online).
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

    if (attachment.fileId) {
      const a = document.createElement('a');
      a.href = `/api/media/${encodeURIComponent(attachment.fileId)}?download=1`;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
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
 * Safely evicts synced/external cached blobs to free device storage without ever touching `pending_upload`.
 */
export async function clearSyncedMediaCache(userId: string): Promise<number> {
  if (typeof window === 'undefined') return 0;
  const db = getOfflineDb();
  const clearableIds = await db.mediaBlobs
    .where('userId')
    .equals(userId)
    .filter((b) => b.uploadStatus !== 'pending_upload')
    .primaryKeys();

  if (clearableIds.length > 0) {
    await db.mediaBlobs.bulkDelete(clearableIds);
  }
  return clearableIds.length;
}
