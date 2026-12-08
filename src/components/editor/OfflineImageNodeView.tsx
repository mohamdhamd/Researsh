'use client';

import React, { useEffect, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ImageOff, Trash2, ZoomIn } from 'lucide-react';
import { getOfflineDb } from '@/lib/offline/db';

export function OfflineImageNodeView({
  node,
  deleteNode,
  editor,
}: NodeViewProps) {
  const src = String(node.attrs.src ?? '');
  const alt = String(node.attrs.alt ?? '');
  const title = String(node.attrs.title ?? '');
  const attachmentId =
    typeof node.attrs.attachmentId === 'string'
      ? node.attrs.attachmentId
      : null;

  const cachedRecord = useLiveQuery(async () => {
    if (!attachmentId || typeof window === 'undefined') return undefined;
    return getOfflineDb().mediaBlobs.get(attachmentId);
  }, [attachmentId]);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [cloudUrl, setCloudUrl] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!cachedRecord?.blob) {
      setBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(cachedRecord.blob);
    setBlobUrl(url);
    setLoadFailed(false);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [cachedRecord]);

  // Cross-device fallback: if blob isn't cached yet on this device, check local report metadata for an R2 key
  useEffect(() => {
    let active = true;
    if (
      blobUrl ||
      !attachmentId ||
      typeof window === 'undefined' ||
      !navigator.onLine ||
      (!src.startsWith('/offline-media/') && Boolean(src))
    ) {
      setCloudUrl(null);
      return;
    }

    async function lookupR2Url() {
      try {
        const reports = await getOfflineDb().reports.toArray();
        for (const r of reports) {
          const match = (r.attachments ?? []).find((a) => a.id === attachmentId);
          if (match?.r2Key) {
            const qs = new URLSearchParams({
              key: match.r2Key,
              download: '0',
              name: match.title,
            });
            const res = await fetch(`/api/media/presign-download?${qs.toString()}`);
            const data = (await res.json().catch(() => ({}))) as { url?: string };
            if (active && res.ok && data.url) {
              setCloudUrl(data.url);
              setLoadFailed(false);
            }
            return;
          }
        }
      } catch {
        // Offline / not cached
      }
    }

    void lookupR2Url();
    return () => {
      active = false;
    };
  }, [blobUrl, attachmentId, src]);

  const resolvedSrc = blobUrl || cloudUrl || src;
  const isEditable = editor.isEditable;

  return (
    <NodeViewWrapper className="my-4">
      <figure
        contentEditable={false}
        className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28] select-none"
      >
        {resolvedSrc && !loadFailed ? (
          <div className="relative group flex justify-center bg-black/5 dark:bg-black/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolvedSrc}
              alt={alt || title || 'صورة بحثية'}
              onError={() => setLoadFailed(true)}
              onClick={() => {
                if (!isEditable && attachmentId) {
                  window.dispatchEvent(
                    new CustomEvent('research-open-image-lightbox', {
                      detail: { attachmentId },
                    })
                  );
                }
              }}
              className={`max-h-[440px] w-auto max-w-full object-contain ${
                !isEditable && attachmentId ? 'cursor-zoom-in' : ''
              }`}
            />

            {!isEditable && attachmentId && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('research-open-image-lightbox', {
                      detail: { attachmentId },
                    })
                  )
                }
                aria-label="تكبير الصورة"
                className="absolute bottom-2 end-2 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-black/60 text-white backdrop-blur-xs hover:bg-black/80"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            )}

            {isEditable && (
              <button
                type="button"
                onClick={deleteNode}
                aria-label="إزالة الصورة من المتن"
                className="absolute top-2 end-2 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-rose-600/90 text-white hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            <ImageOff className="h-6 w-6 opacity-70" />
            <span>الصورة غير محفوظة أوفلاين حاليًا — احفظها من تبويب المرفقات.</span>
          </div>
        )}

        {(title || alt || cachedRecord) && (
          <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] px-3.5 py-2 text-xs text-[#4B5563] dark:border-[#262B38] dark:text-[#9CA3AF]">
            <span dir="auto">{title || alt}</span>
            {cachedRecord && (
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                أوفلاين ✓
              </span>
            )}
          </figcaption>
        )}
      </figure>
    </NodeViewWrapper>
  );
}
