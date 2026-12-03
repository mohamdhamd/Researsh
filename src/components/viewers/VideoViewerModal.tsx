'use client';

import React, { useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  ExternalLink,
  Film,
  Loader2,
  Plus,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import type { ReportAttachmentItem, ReportNoteItem } from '@/types';

interface ParsedVideoInfo {
  provider: 'youtube' | 'vimeo' | 'direct' | 'external';
  embedUrl?: string;
  thumbnailUrl?: string;
}

export function parseVideoUrl(rawUrl?: string): ParsedVideoInfo {
  if (!rawUrl) return { provider: 'external' };
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase();

    // YouTube variants
    let ytId: string | null = null;
    if (host.includes('youtu.be')) {
      ytId = url.pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (host.includes('youtube.com')) {
      if (url.pathname.startsWith('/watch')) {
        ytId = url.searchParams.get('v');
      } else if (
        url.pathname.startsWith('/shorts/') ||
        url.pathname.startsWith('/embed/')
      ) {
        ytId = url.pathname.split('/').filter(Boolean)[1] ?? null;
      }
    }
    if (ytId) {
      return {
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?rel=0`,
        thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg`,
      };
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const id = url.pathname.split('/').filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) {
        return {
          provider: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${id}`,
        };
      }
    }

    // Direct HTML5 Video
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url.pathname)) {
      return { provider: 'direct', embedUrl: rawUrl };
    }
  } catch {
    // Fallback cleanly
  }
  return { provider: 'external' };
}

interface VideoViewerModalProps {
  open: boolean;
  attachment: ReportAttachmentItem | null;
  notes: ReportNoteItem[];
  onClose: () => void;
  onAddTimestampNote: (payload: {
    quote: string;
    noteText: string;
  }) => Promise<void>;
}

export function VideoViewerModal({
  open,
  attachment,
  notes,
  onClose,
  onAddTimestampNote,
}: VideoViewerModalProps) {
  const { isOnline, showToast } = useAppContext();
  const [timecode, setTimecode] = useState('');
  const [noteText, setNoteText] = useState('');
  const [saving, setSaving] = useState(false);
  const [thumbError, setThumbError] = useState(false);

  const videoMeta = useMemo(
    () => parseVideoUrl(attachment?.externalUrl),
    [attachment?.externalUrl]
  );

  const relatedNotes = useMemo(() => {
    if (!attachment) return [];
    const marker = `[فيديو: ${attachment.title}`;
    return notes.filter((n) => n.quote.startsWith(marker));
  }, [notes, attachment]);

  if (!attachment) return null;

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!attachment || !noteText.trim() || saving) return;
    const cleanTime = timecode.trim() || 'ملاحظة عامة';
    setSaving(true);
    try {
      await onAddTimestampNote({
        quote: `[فيديو: ${attachment.title} — ${cleanTime}]`,
        noteText: noteText.trim(),
      });
      setTimecode('');
      setNoteText('');
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyLink() {
    if (!attachment?.externalUrl) return;
    try {
      await navigator.clipboard.writeText(attachment.externalUrl);
      showToast('تم نسخ رابط الفيديو.', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي.', 'error');
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={attachment.title}
      badge="مرجع فيديو"
      maxWidthClass="sm:max-w-2xl"
    >
      <div className="space-y-4">
        {/* Online Video Player OR Clean Offline Study Card */}
        {isOnline && videoMeta.embedUrl ? (
          <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-black dark:border-[#262B38]">
            {videoMeta.provider === 'direct' ? (
              <video
                src={videoMeta.embedUrl}
                controls
                playsInline
                className="h-full w-full"
              />
            ) : (
              <iframe
                src={videoMeta.embedUrl}
                title={attachment.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]">
            <div className="relative flex aspect-video items-center justify-center bg-[#111827] text-white">
              {videoMeta.thumbnailUrl && !thumbError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={videoMeta.thumbnailUrl}
                  alt={attachment.title}
                  onError={() => setThumbError(true)}
                  className="h-full w-full object-cover opacity-55"
                />
              ) : (
                <Film className="h-12 w-12 opacity-60" />
              )}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 px-4 text-center">
                {!isOnline ? (
                  <>
                    <WifiOff className="h-6 w-6 text-amber-300" />
                    <p className="text-sm font-bold">
                      الفيديو متاح للمشاهدة أونلاين فقط
                    </p>
                    <p className="text-xs text-white/80">
                      ملخصك وملاحظات التوقيتات أدناه متاحة بالكامل دون إنترنت.
                    </p>
                  </>
                ) : (
                  <p className="text-sm font-semibold">
                    الرابط الخارجي غير قابل للتضمين المباشر — افتحه في المتصفح
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Saved Offline Summary & URL Controls */}
        {(attachment.caption || attachment.externalUrl) && (
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-2.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
            {attachment.caption && (
              <p dir="auto" className="text-sm leading-relaxed">
                {attachment.caption}
              </p>
            )}
            {attachment.externalUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium dark:border-[#262B38] dark:bg-[#12151C]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ الرابط</span>
                </button>
                {isOnline && (
                  <a
                    href={attachment.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>فتح الفيديو خارجياً</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Quick Timestamp Note Adder */}
        <form
          onSubmit={handleAddNote}
          className="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2.5 dark:border-[#262B38]"
        >
          <h4 className="flex items-center gap-1.5 text-sm font-bold">
            <Clock className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>إضافة ملاحظة بتوقيت</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              dir="ltr"
              value={timecode}
              onChange={(e) => setTimecode(e.target.value)}
              placeholder="04:20"
              aria-label="توقيت الفيديو"
              className="min-h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-center dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="فكرة مهمة في هذه الدقيقة *"
              aria-label="نص الملاحظة"
              className="min-h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base sm:col-span-2 dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !noteText.trim()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs sm:text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>حفظ الملاحظة بالتوقيت</span>
            </button>
          </div>
        </form>

        {/* Linked Video Timestamp Notes */}
        {relatedNotes.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              ملاحظاتك على هذا الفيديو ({relatedNotes.length})
            </h4>
            {relatedNotes.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 space-y-1 dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
                  {n.quote}
                </span>
                <p dir="auto" className="text-sm leading-relaxed">
                  {n.noteText}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
