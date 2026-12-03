'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  Download,
  Loader2,
  Maximize2,
  StickyNote,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import type { MediaBlobRecord } from '@/lib/offline/db';
import {
  cacheAttachmentForOffline,
  downloadAttachmentToDevice,
  formatBytes,
} from '@/lib/offline/media-vault';
import type { ReportAttachmentItem } from '@/types';

interface PdfViewerModalProps {
  open: boolean;
  userId: string;
  reportClientId: string;
  attachment: ReportAttachmentItem | null;
  cachedBlob?: MediaBlobRecord;
  onClose: () => void;
  onAddPageNote: (pageNumber: number) => void;
}

export function PdfViewerModal({
  open,
  userId,
  reportClientId,
  attachment,
  cachedBlob,
  onClose,
  onAddPageNote,
}: PdfViewerModalProps) {
  const { isOnline, showToast } = useAppContext();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<{
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (opts: { scale: number }) => { width: number; height: number };
      render: (params: {
        canvas: HTMLCanvasElement;
        canvasContext: CanvasRenderingContext2D;
        viewport: { width: number; height: number };
        transform?: number[];
      }) => { promise: Promise<void>; cancel: () => void };
    }>;
    cleanup?: () => Promise<unknown>;
  } | null>(null);

  const [loadingDoc, setLoadingDoc] = useState(false);
  const [renderingPage, setRenderingPage] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoomFactor, setZoomFactor] = useState(1);
  const [cachingProgress, setCachingProgress] = useState<number | null>(null);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Load PDF document from IndexedDB Blob first, fallback to GridFS/Proxy when online
  useEffect(() => {
    if (!open || !attachment) return;
    const currentAttachment = attachment;
    let cancelled = false;

    async function loadDocument() {
      setLoadingDoc(true);
      setDocError(null);
      setNumPages(0);
      setPageNumber(1);
      setPageInput('1');
      setZoomFactor(1);

      try {
        let arrayBuffer: ArrayBuffer;

        if (cachedBlob?.blob) {
          arrayBuffer = await cachedBlob.blob.arrayBuffer();
        } else {
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            throw new Error(
              'ملف الـ PDF غير محفوظ أوفلاين بعد — اتصل بالإنترنت واضغط «حفظ للأوفلاين» لقراءته بدون شبكة.'
            );
          }

          const url = currentAttachment.fileId
            ? `/api/media/${encodeURIComponent(currentAttachment.fileId)}`
            : currentAttachment.externalUrl
            ? `/api/media/proxy?url=${encodeURIComponent(currentAttachment.externalUrl)}`
            : null;

          if (!url) {
            throw new Error('لا يوجد مسار لتحميل ملف الـ PDF.');
          }

          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) {
            const errJson = (await res.json().catch(() => ({}))) as {
              error?: string;
            };
            throw new Error(errJson.error ?? 'تعذر تحميل ملف الـ PDF.');
          }
          arrayBuffer = await res.arrayBuffer();
        }

        if (cancelled) return;

        // Dynamically load pdfjs-dist ONLY on browser client with local pre-cached worker
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(arrayBuffer),
        });
        const doc = await loadingTask.promise;

        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        pdfDocRef.current = doc as unknown as typeof pdfDocRef.current;
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setDocError(
            err instanceof Error ? err.message : 'تعذر فتح ملف الـ PDF.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingDoc(false);
        }
      }
    }

    void loadDocument();

    return () => {
      cancelled = true;
      const doc = pdfDocRef.current;
      pdfDocRef.current = null;
      void doc?.cleanup?.();
    };
  }, [open, attachment?.id, Boolean(cachedBlob?.blob)]); // eslint-disable-line react-hooks/exhaustive-deps

  // Render active page onto responsive HiDPI canvas
  useEffect(() => {
    if (!open || !pdfDocRef.current || numPages === 0) return;

    let cancelled = false;
    let renderTask: { promise: Promise<void>; cancel: () => void } | null = null;

    async function renderActivePage() {
      const doc = pdfDocRef.current;
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!doc || !canvas || !container) return;

      setRenderingPage(true);
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const availableWidth = Math.max(260, container.clientWidth - 24);
        const fitScale = availableWidth / baseViewport.width;
        const effectiveScale = Math.max(0.4, fitScale * zoomFactor);
        const viewport = page.getViewport({ scale: effectiveScale });

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });

        await renderTask.promise;
      } catch {
        // Ignore expected render cancellation when switching pages fast
      } finally {
        if (!cancelled) {
          setRenderingPage(false);
        }
      }
    }

    void renderActivePage();

    const onResize = () => {
      if (zoomFactor === 1) {
        void renderActivePage();
      }
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      renderTask?.cancel();
      window.removeEventListener('resize', onResize);
    };
  }, [open, numPages, pageNumber, zoomFactor]);

  if (!open || !attachment) return null;

  function goToPage(nextPage: number) {
    if (numPages <= 0) return;
    const clamped = Math.max(1, Math.min(numPages, nextPage));
    setPageNumber(clamped);
    setPageInput(String(clamped));
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSaveOffline() {
    if (!attachment || cachingProgress !== null) return;
    setCachingProgress(1);
    try {
      await cacheAttachmentForOffline({
        userId,
        reportClientId,
        attachment,
        onProgress: (pct) => setCachingProgress(pct),
      });
      showToast('تم حفظ الـ PDF للقراءة أوفلاين بنجاح.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر حفظ الملف أوفلاين.',
        'error'
      );
    } finally {
      setCachingProgress(null);
    }
  }

  async function handleDownload() {
    if (!attachment) return;
    try {
      await downloadAttachmentToDevice(userId, reportClientId, attachment);
      showToast('بدأ تنزيل الملف على جهازك.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر تنزيل الملف.',
        'error'
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`قارئ PDF: ${attachment.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#F3F4F6] text-[#111827] dark:bg-[#0B0D11] dark:text-[#F3F4F6]"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white px-3 py-2.5 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق قارئ PDF"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28]"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h2 className="truncate text-sm sm:text-base font-bold">
              {attachment.title}
            </h2>
            <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
              {cachedBlob
                ? `متاح أوفلاين ✓ (${formatBytes(cachedBlob.sizeBytes)})`
                : isOnline
                ? 'عرض من السحابة'
                : 'غير محفوظ أوفلاين'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!cachedBlob && (
            <button
              type="button"
              disabled={cachingProgress !== null || !isOnline}
              onClick={handleSaveOffline}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-xs sm:text-sm font-semibold text-white disabled:opacity-55 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {cachingProgress !== null ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="tabular-nums">{cachingProgress}%</span>
                </>
              ) : (
                <>
                  <CloudDownload className="h-4 w-4" />
                  <span className="hidden sm:inline">حفظ للأوفلاين</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            aria-label="تنزيل على الجهاز"
            title="تنزيل على الجهاز"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs sm:text-sm font-medium hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28]"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">تنزيل</span>
          </button>
        </div>
      </header>

      {/* Canvas Reader Body */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-3 flex flex-col items-center min-h-0"
      >
        {loadingDoc ? (
          <div className="my-auto flex flex-col items-center gap-3 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            <Loader2 className="h-8 w-8 animate-spin text-[#0F766E] dark:text-[#14B8A6]" />
            <span>جاري تحميل صفحات الـ PDF...</span>
          </div>
        ) : docError ? (
          <div className="my-auto max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center shadow-sm dark:border-[#262B38] dark:bg-[#12151C] space-y-3">
            {isOnline ? (
              <AlertCircle className="mx-auto h-8 w-8 text-rose-600 dark:text-rose-400" />
            ) : (
              <WifiOff className="mx-auto h-8 w-8 text-[#6B7280]" />
            )}
            <p className="text-sm leading-relaxed">{docError}</p>
            {attachment.externalUrl && (
              <a
                href={attachment.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#0F766E] dark:border-[#262B38] dark:text-[#14B8A6]"
              >
                فتح الرابط الأصلي في المتصفح
              </a>
            )}
          </div>
        ) : (
          <div className="relative flex flex-col items-center">
            {renderingPage && (
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs text-white">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>جاري رسم الصفحة...</span>
              </div>
            )}
            <canvas
              ref={canvasRef}
              className="rounded-lg bg-white shadow-md border border-[#E5E7EB] dark:border-[#262B38]"
            />
          </div>
        )}
      </div>

      {/* Bottom Sticky Controls Bar */}
      {numPages > 0 && !docError && (
        <footer className="border-t border-[#E5E7EB] bg-white px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] dark:border-[#262B38] dark:bg-[#12151C]">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 overflow-x-auto">
            {/* Page Navigation */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={pageNumber <= 1}
                onClick={() => goToPage(pageNumber - 1)}
                aria-label="الصفحة السابقة"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] disabled:opacity-40 dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <ChevronRight className="h-5 w-5 ltr:rotate-180" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(pageInput);
                  if (!Number.isNaN(parsed)) goToPage(parsed);
                }}
                className="flex items-center gap-1 text-xs sm:text-sm tabular-nums"
              >
                <input
                  type="number"
                  min={1}
                  max={numPages}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = Number(pageInput);
                    if (!Number.isNaN(parsed)) goToPage(parsed);
                  }}
                  aria-label="رقم الصفحة"
                  className="h-11 w-14 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-2 text-center text-base font-semibold dark:border-[#2E3545] dark:bg-[#1A1E28]"
                />
                <span className="text-[#6B7280] dark:text-[#9CA3AF]">
                  / {numPages}
                </span>
              </form>

              <button
                type="button"
                disabled={pageNumber >= numPages}
                onClick={() => goToPage(pageNumber + 1)}
                aria-label="الصفحة التالية"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] disabled:opacity-40 dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <ChevronLeft className="h-5 w-5 ltr:rotate-180" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setZoomFactor((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))
                }
                aria-label="تصغير"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setZoomFactor(1)}
                aria-label="ملائمة العرض"
                title="ملائمة العرض"
                className="inline-flex h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 text-xs font-semibold tabular-nums dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>{Math.round(zoomFactor * 100)}%</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setZoomFactor((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
                }
                aria-label="تكبير"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            {/* Add Note for Active PDF Page */}
            <button
              type="button"
              onClick={() => onAddPageNote(pageNumber)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs sm:text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <StickyNote className="h-4 w-4" />
              <span className="whitespace-nowrap">ملاحظة ص {pageNumber}</span>
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
