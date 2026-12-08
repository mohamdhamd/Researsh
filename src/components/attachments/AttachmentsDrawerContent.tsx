'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { getOfflineDb, type MediaBlobRecord } from '@/lib/offline/db';
import {
  cacheAttachmentForOffline,
  downloadAttachmentToDevice,
  formatBytes,
} from '@/lib/offline/media-vault';
import type { AttachmentKind, ReportAttachmentItem } from '@/types';

type MediaFilter = 'all' | 'images' | 'pdfs' | 'audio' | 'videos';

const KIND_LABELS: Record<AttachmentKind, string> = {
  image: 'صورة مرفوعة',
  pdf: 'ملف PDF',
  audio: 'ملف صوتي',
  image_link: 'رابط صورة',
  pdf_link: 'رابط PDF',
  video_link: 'فيديو',
};

interface AttachmentsDrawerContentProps {
  userId: string;
  reportClientId: string;
  attachments: ReportAttachmentItem[];
  mediaMap: Map<string, MediaBlobRecord>;
  onOpenAddSheet: () => void;
  onOpenViewer: (att: ReportAttachmentItem) => void;
  onInsertImageIntoEditor: (att: ReportAttachmentItem) => void;
  onDeleteAttachment: (att: ReportAttachmentItem) => Promise<void>;
}

export function AttachmentsDrawerContent({
  userId,
  reportClientId,
  attachments,
  mediaMap,
  onOpenAddSheet,
  onOpenViewer,
  onInsertImageIntoEditor,
  onDeleteAttachment,
}: AttachmentsDrawerContentProps) {
  const { isOnline, showToast } = useAppContext();

  const [filter, setFilter] = useState<MediaFilter>('all');
  const [cachingMap, setCachingMap] = useState<Record<string, number>>({});
  const [bulkStatus, setBulkStatus] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return attachments.filter((att) => {
      if (filter === 'images') {
        return att.kind === 'image' || att.kind === 'image_link';
      }
      if (filter === 'pdfs') {
        return att.kind === 'pdf' || att.kind === 'pdf_link';
      }
      if (filter === 'audio') {
        return att.kind === 'audio';
      }
      if (filter === 'videos') {
        return att.kind === 'video_link';
      }
      return true;
    });
  }, [attachments, filter]);

  const uncachedBinaryAttachments = useMemo(() => {
    return attachments.filter(
      (att) => att.kind !== 'video_link' && !mediaMap.has(att.id)
    );
  }, [attachments, mediaMap]);

  async function handleCacheSingle(att: ReportAttachmentItem) {
    if (cachingMap[att.id] !== undefined) return;
    setCachingMap((prev) => ({ ...prev, [att.id]: 1 }));
    try {
      await cacheAttachmentForOffline({
        userId,
        reportClientId,
        attachment: att,
        onProgress: (pct) =>
          setCachingMap((prev) => ({ ...prev, [att.id]: pct })),
      });
      showToast(`تم حفظ «${att.title}» للقراءة أوفلاين.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر حفظ الملف أوفلاين.',
        'error'
      );
    } finally {
      setCachingMap((prev) => {
        const next = { ...prev };
        delete next[att.id];
        return next;
      });
    }
  }

  async function handleCacheAllReportMedia() {
    if (!isOnline) {
      showToast('يلزم اتصال بالإنترنت لتنزيل المرفقات غير المحفوظة.', 'info');
      return;
    }
    if (uncachedBinaryAttachments.length === 0 || bulkStatus) return;

    let doneCount = 0;
    const total = uncachedBinaryAttachments.length;
    setBulkStatus(`0 / ${total}`);

    for (const att of uncachedBinaryAttachments) {
      try {
        await cacheAttachmentForOffline({
          userId,
          reportClientId,
          attachment: att,
        });
      } catch {
        // Continue remaining items
      }
      doneCount += 1;
      setBulkStatus(`${doneCount} / ${total}`);
    }

    setBulkStatus(null);
    showToast('اكتمل تنزيل مرفقات التقرير للاستخدام أوفلاين.', 'success');
  }

  async function handleDownloadDevice(att: ReportAttachmentItem) {
    try {
      await downloadAttachmentToDevice(userId, reportClientId, att);
      showToast('بدأ تنزيل الملف على جهازك.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر تنزيل الملف.',
        'error'
      );
    }
  }

  async function handleDelete(att: ReportAttachmentItem) {
    await onDeleteAttachment(att);
    await getOfflineDb().mediaBlobs.delete(att.id).catch(() => {});
  }

  return (
    <div className="space-y-4">
      {/* Top Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenAddSheet}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          <Plus className="h-4 w-4" />
          <span>إضافة صورة / PDF / صوت / فيديو</span>
        </button>

        {uncachedBinaryAttachments.length > 0 && (
          <button
            type="button"
            disabled={!isOnline || Boolean(bulkStatus)}
            onClick={handleCacheAllReportMedia}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium hover:bg-[#F3F4F6] disabled:opacity-55 dark:border-[#262B38] dark:bg-[#1A1E28]"
          >
            {bulkStatus ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="tabular-nums">جاري التنزيل ({bulkStatus})</span>
              </>
            ) : (
              <>
                <CloudDownload className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>
                  تنزيل كل المرفقات للأوفلاين ({uncachedBinaryAttachments.length})
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { key: 'all', label: `الكل (${attachments.length})` },
            { key: 'images', label: 'صور' },
            { key: 'pdfs', label: 'PDF' },
            { key: 'audio', label: 'صوتيات' },
            { key: 'videos', label: 'فيديوهات' },
          ] as const
        ).map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={() => setFilter(pill.key)}
            className={`min-h-11 shrink-0 rounded-xl border px-3.5 text-xs sm:text-sm font-medium transition-colors ${
              filter === pill.key
                ? 'border-[#0F766E] bg-[#0F766E]/10 font-bold text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Empty or Filtered Attachment Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] p-8 text-center text-sm text-[#6B7280] dark:border-[#2E3545] dark:text-[#9CA3AF]">
          <p className="font-semibold">لا توجد مرفقات مطابقة في هذا التصنيف</p>
          <p className="mt-1 text-xs">
            ارفع صورًا أو ملفات PDF لقراءتها داخل المتصفح حتى بدون إنترنت، أو أضف
            روابط فيديو مع ملاحظاتك.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((att) => {
            const cached = mediaMap.get(att.id);
            const cachingPct = cachingMap[att.id];
            const isImage = att.kind === 'image' || att.kind === 'image_link';
            const isPdf = att.kind === 'pdf' || att.kind === 'pdf_link';
            const isAudio = att.kind === 'audio';
            const isVideo = att.kind === 'video_link';

            return (
              <div
                key={att.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 sm:p-4 space-y-3 dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E5E7EB] text-[#0F766E] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#14B8A6]">
                      {isImage ? (
                        <ImageIcon className="h-5 w-5" />
                      ) : isPdf ? (
                        <FileText className="h-5 w-5" />
                      ) : isAudio ? (
                        <Music className="h-5 w-5" />
                      ) : (
                        <Film className="h-5 w-5" />
                      )}
                    </span>

                    <div className="min-w-0 space-y-1">
                      <h5 className="font-bold text-sm text-[#111827] dark:text-[#F3F4F6]">
                        {att.title}
                      </h5>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md bg-white px-2 py-0.5 font-medium text-[#374151] dark:bg-[#12151C] dark:text-[#D1D5DB]">
                          {KIND_LABELS[att.kind]}
                        </span>

                        {(cached?.sizeBytes || att.sizeBytes) && (
                          <span className="tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                            {formatBytes(cached?.sizeBytes ?? att.sizeBytes)}
                          </span>
                        )}

                        {cached?.uploadStatus === 'pending_upload' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
                            بانتظار الرفع • جاهز أوفلاين ✓
                          </span>
                        ) : cached?.uploadStatus === 'local_only' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-900 dark:bg-sky-900/50 dark:text-sky-200">
                            محفوظ على جهازك فقط ✓
                          </span>
                        ) : cached ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>جاهز أوفلاين ✓</span>
                          </span>
                        ) : isVideo ? (
                          <span className="rounded-full bg-[#E5E7EB] px-2 py-0.5 font-medium text-[#4B5563] dark:bg-[#262B38] dark:text-[#D1D5DB]">
                            مشاهدة أونلاين
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#E5E7EB] px-2 py-0.5 font-medium text-[#4B5563] dark:bg-[#262B38] dark:text-[#9CA3AF]">
                            أونلاين فقط
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDelete(att)}
                    aria-label={`حذف ${att.title}`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {att.caption && (
                  <p
                    dir="auto"
                    className="rounded-xl bg-white px-3 py-2 text-xs leading-relaxed text-[#4B5563] dark:bg-[#12151C] dark:text-[#D1D5DB]"
                  >
                    {att.caption}
                  </p>
                )}

                {cachingPct !== undefined && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB] dark:bg-[#262B38]">
                      <div
                        className="h-full bg-[#0F766E] transition-all dark:bg-[#14B8A6]"
                        style={{ width: `${cachingPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] tabular-nums text-[#6B7280]">
                      جاري التنزيل للتخزين المحلي... {cachingPct}%
                    </p>
                  </div>
                )}

                {/* Card Actions (>= 44x44px touch targets) */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenViewer(att)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-semibold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                  >
                    {isAudio ? (
                      <Play className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                    <span>{isAudio ? 'تشغيل الصوت' : 'عرض داخل التطبيق'}</span>
                  </button>

                  {!isVideo && !cached && (
                    <button
                      type="button"
                      disabled={!isOnline || cachingPct !== undefined}
                      onClick={() => void handleCacheSingle(att)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                    >
                      <CloudDownload className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span>حفظ للأوفلاين</span>
                    </button>
                  )}

                  {!isVideo && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadDevice(att)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                    >
                      <Download className="h-4 w-4" />
                      <span>تنزيل على الجهاز</span>
                    </button>
                  )}

                  {isImage && (
                    <button
                      type="button"
                      onClick={() => onInsertImageIntoEditor(att)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#0F766E] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#14B8A6]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>إدراج بالتقرير</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
