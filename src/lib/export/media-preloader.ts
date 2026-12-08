'use client';

import { getOfflineDb } from '@/lib/offline/db';
import { resolveCloudDownloadUrl } from '@/lib/offline/media-vault';
import type { ReportAttachmentItem } from '@/types';

export interface PreloadedMediaResult {
  /** Maps attachmentId -> usable image URL (ObjectURL from IndexedDB Blob or Server/Proxy URL) */
  resolvedUrls: Record<string, string>;
  /** Revoke function to release temporary ObjectURLs cleanly after print */
  cleanup: () => void;
}

/**
 * Resolves offline IndexedDB image blobs into ObjectURLs and falls back cleanly
 * to authenticated GridFS or proxy URLs when online.
 */
export async function resolveExportMediaUrls(params: {
  attachments: ReportAttachmentItem[];
  inlineAttachmentIds: string[];
}): Promise<PreloadedMediaResult> {
  const createdObjectUrls: string[] = [];
  const resolvedUrls: Record<string, string> = {};
  const attachmentById = new Map(params.attachments.map((a) => [a.id, a]));

  const targetIds = new Set<string>([
    ...params.inlineAttachmentIds,
    ...params.attachments
      .filter((a) => a.kind === 'image' || a.kind === 'image_link')
      .map((a) => a.id),
  ]);

  const online =
    typeof navigator === 'undefined' ? true : navigator.onLine;

  for (const attId of targetIds) {
    try {
      const cached = await getOfflineDb().mediaBlobs.get(attId);
      if (cached?.blob) {
        const objUrl = URL.createObjectURL(cached.blob);
        createdObjectUrls.push(objUrl);
        resolvedUrls[attId] = objUrl;
        continue;
      }
    } catch {
      // Continue to online fallback if IndexedDB unavailable
    }

    if (!online) continue;

    const meta = attachmentById.get(attId);
    if (meta) {
      try {
        const url = await resolveCloudDownloadUrl(meta, { download: false });
        if (url) {
          resolvedUrls[attId] = url;
        }
      } catch {
        // Skip unreachable attachment safely
      }
    }
  }

  return {
    resolvedUrls,
    cleanup: () => {
      for (const url of createdObjectUrls) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore already-revoked URLs
        }
      }
    },
  };
}

/**
 * Waits until web fonts and all <img> elements inside `#research-print-root` are fully decoded
 * so zero blank visuals ever appear in browser PDF export.
 */
export async function waitForPrintAssetsReady(
  rootElement: HTMLElement | null
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  if (!rootElement) return;

  const images = Array.from(rootElement.querySelectorAll('img'));
  await Promise.all(
    images.map(async (img) => {
      if (!img.getAttribute('src')) return;

      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 6000);
          const done = () => {
            window.clearTimeout(timer);
            resolve();
          };
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
      }

      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );
}

/**
 * Sanitizes an Arabic/English report title into a safe OS PDF filename.
 */
export function buildPdfFilenameTitle(reportTitle: string): string {
  const datePart = new Date().toISOString().slice(0, 10);
  const cleanTitle = reportTitle
    .trim()
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .slice(0, 70);
  return `${cleanTitle || 'تقرير-بحثي'}-${datePart}`;
}
