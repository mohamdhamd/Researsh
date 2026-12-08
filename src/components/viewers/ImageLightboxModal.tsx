'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  Download,
  Loader2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import type { MediaBlobRecord } from '@/lib/offline/db';
import {
  cacheAttachmentForOffline,
  downloadAttachmentToDevice,
  resolveCloudDownloadUrl,
} from '@/lib/offline/media-vault';
import type { ReportAttachmentItem } from '@/types';

interface ImageLightboxModalProps {
  open: boolean;
  userId: string;
  reportClientId: string;
  images: ReportAttachmentItem[];
  activeId: string | null;
  mediaMap: Map<string, MediaBlobRecord>;
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function ImageLightboxModal({
  open,
  userId,
  reportClientId,
  images,
  activeId,
  mediaMap,
  onSelect,
  onClose,
}: ImageLightboxModalProps) {
  const { isOnline, showToast } = useAppContext();
  const [scale, setScale] = useState(1);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [cloudUrl, setCloudUrl] = useState<string | null>(null);
  const [caching, setCaching] = useState(false);

  const activeIndex = images.findIndex((img) => img.id === activeId);
  const activeImage = activeIndex >= 0 ? images[activeIndex] : images[0] ?? null;
  const cachedRecord = activeImage ? mediaMap.get(activeImage.id) : undefined;

  useEffect(() => {
    setScale(1);
  }, [activeImage?.id, open]);

  useEffect(() => {
    if (!open || !cachedRecord?.blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(cachedRecord.blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, cachedRecord]);

  useEffect(() => {
    let active = true;
    if (!open || cachedRecord?.blob || !activeImage || !activeImage.r2Key || !isOnline) {
      setCloudUrl(null);
      return;
    }
    void resolveCloudDownloadUrl(activeImage, { download: false })
      .then((url) => {
        if (active) setCloudUrl(url);
      })
      .catch(() => {
        if (active) setCloudUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open, cachedRecord?.blob, activeImage, isOnline]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !activeImage) return null;

  const displaySrc =
    objectUrl ||
    cloudUrl ||
    (activeImage.fileId
      ? `/api/media/${encodeURIComponent(activeImage.fileId)}`
      : activeImage.externalUrl || '');

  async function handleSaveOffline() {
    if (!activeImage || caching) return;
    setCaching(true);
    try {
      await cacheAttachmentForOffline({
        userId,
        reportClientId,
        attachment: activeImage,
      });
      showToast('تم حفظ الصورة أوفلاين بنجاح.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر حفظ الصورة أوفلاين.',
        'error'
      );
    } finally {
      setCaching(false);
    }
  }

  async function handleDownload() {
    if (!activeImage) return;
    try {
      await downloadAttachmentToDevice(userId, reportClientId, activeImage);
      showToast('بدأ تنزيل الصورة.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر تنزيل الصورة.',
        'error'
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`عرض الصورة: ${activeImage.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
    >
      {/* Top Toolbar */}
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm sm:text-base font-bold">
              {activeImage.title}
            </h2>
            <p className="text-[11px] text-white/70 tabular-nums">
              {images.length > 1
                ? `${activeIndex + 1} / ${images.length} • `
                : ''}
              {cachedRecord ? 'محفوظة أوفلاين ✓' : 'أونلاين فقط'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!cachedRecord && (
            <button
              type="button"
              disabled={caching || !isOnline}
              onClick={handleSaveOffline}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#14B8A6] px-3 text-xs sm:text-sm font-semibold text-[#0B0D11] disabled:opacity-50"
            >
              {caching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CloudDownload className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">حفظ للأوفلاين</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            aria-label="تنزيل الصورة"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs sm:text-sm font-medium hover:bg-white/20"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">تنزيل</span>
          </button>
        </div>
      </header>

      {/* Main Zoomable Canvas */}
      <div className="relative flex-1 overflow-auto flex items-center justify-center p-4 min-h-0">
        {displaySrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={displaySrc}
            alt={activeImage.title}
            style={{ transform: `scale(${scale})` }}
            className="max-h-full max-w-full rounded-lg object-contain transition-transform duration-150"
          />
        ) : (
          <p className="text-sm text-white/75">تعذر عرض الصورة حاليًا.</p>
        )}
      </div>

      {/* Caption & Bottom Navigation / Zoom */}
      <footer className="border-t border-white/10 bg-black/75 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
        {activeImage.caption && (
          <p
            dir="auto"
            className="mx-auto max-w-2xl text-center text-xs sm:text-sm text-white/85"
          >
            {activeImage.caption}
          </p>
        )}

        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() => onSelect(images[activeIndex - 1].id)}
                  aria-label="الصورة السابقة"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 disabled:opacity-35 hover:bg-white/20"
                >
                  <ChevronRight className="h-5 w-5 ltr:rotate-180" />
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= images.length - 1}
                  onClick={() => onSelect(images[activeIndex + 1].id)}
                  aria-label="الصورة التالية"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 disabled:opacity-35 hover:bg-white/20"
                >
                  <ChevronLeft className="h-5 w-5 ltr:rotate-180" />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(1, Number((s - 0.5).toFixed(2))))}
              aria-label="تصغير"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setScale(1)}
              aria-label="إعادة الضبط"
              className="inline-flex h-11 items-center gap-1 rounded-xl bg-white/10 px-3 text-xs font-semibold tabular-nums hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{Math.round(scale * 100)}%</span>
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(3, Number((s + 0.5).toFixed(2))))}
              aria-label="تكبير"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
