'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Link2,
  Loader2,
  Trash2,
  Zap,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { extractFirstHttpUrl } from '@/lib/inbox/url-extract';
import { getOfflineDb } from '@/lib/offline/db';
import { compressImageForVault } from '@/lib/offline/image-compress';
import { createInboxItemLocalFirst } from '@/lib/offline/repository';

export interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
}

function makeUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function createInlinePreviewDataUrl(blob: Blob): Promise<string> {
  if (typeof window === 'undefined') return '';
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
    const maxDim = 420;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return '';
  } finally {
    bitmap?.close();
  }
}

export function QuickCaptureModal({ open, onClose }: QuickCaptureModalProps) {
  const { user, showToast } = useAppContext();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [text, setText] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingMime, setPendingMime] = useState('image/jpeg');
  const [pendingName, setPendingName] = useState('capture.jpg');
  const [processingImage, setProcessingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  const detected = useMemo(() => extractFirstHttpUrl(text), [text]);
  const effectiveUrl = manualUrl.trim() || detected.url;

  const resetForm = () => {
    setText('');
    setManualUrl('');
    setImagePreviewUrl('');
    setPendingBlob(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImage(true);
    try {
      const compressed = await compressImageForVault(file);
      const dataUrl = await createInlinePreviewDataUrl(compressed.blob);
      setPendingBlob(compressed.blob);
      setPendingMime(compressed.mimeType);
      setPendingName(compressed.fileName);
      setImagePreviewUrl(dataUrl);
    } catch {
      showToast('تعذر معالجة الصورة المختارة.', 'error');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user) {
      showToast('يرجى تسجيل الدخول أولاً.', 'error');
      return;
    }

    const trimmedText = text.trim();
    const urlToSave = effectiveUrl;
    if (!trimmedText && !urlToSave && !pendingBlob && !imagePreviewUrl) {
      showToast('اكتب فكرة أو أضف رابطًا أو صورة أولاً.', 'info');
      return;
    }

    setSaving(true);
    try {
      let attachmentId: string | null = null;
      if (pendingBlob) {
        attachmentId = makeUuid();
        await getOfflineDb().mediaBlobs.put({
          attachmentId,
          userId: user.id,
          reportClientId: 'inbox',
          blob: pendingBlob,
          mimeType: pendingMime,
          fileName: pendingName,
          sizeBytes: pendingBlob.size,
          cachedAt: new Date().toISOString(),
          uploadStatus: 'local_only',
        });
      }

      const kind =
        pendingBlob || imagePreviewUrl
          ? 'image'
          : urlToSave
          ? 'link'
          : 'thought';

      await createInboxItemLocalFirst({
        userId: user.id,
        kind,
        content: trimmedText,
        url: urlToSave,
        attachmentId,
        inlineThumbnail: imagePreviewUrl,
      });

      resetForm();
      onClose();
      showToast('تم الحفظ في صندوق الوارد ✓ (يعمل أوفلاين)', 'success');
    } catch {
      showToast('تعذر الحفظ في صندوق الوارد.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="التقاط سريع (5 ثوانٍ)"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-3.5">
        <div className="flex items-center gap-2 rounded-xl bg-[#F0FDFA] px-3 py-2 text-xs text-[#0F766E] dark:bg-[#0F766E]/15 dark:text-[#14B8A6]">
          <Zap className="h-3.5 w-3.5 shrink-0" />
          <span>سجّل فكرتك أو الصق رابطًا أو التقط صورة الآن، وحوّلها لتقرير لاحقًا.</span>
        </div>

        <textarea
          ref={textareaRef}
          dir="auto"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSave();
            }
          }}
          placeholder="اكتب فكرة سريعة، اقتباس، أو الصق رابط مقال هنا..."
          className="w-full rounded-2xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 text-base leading-relaxed text-[#111827] focus:border-[#0F766E] focus:bg-white focus:outline-none dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:bg-[#12151C]"
        />

        {detected.url && !manualUrl.trim() && (
          <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-sky-200">
            <Link2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate" dir="ltr">
              تم التقاط الرابط تلقائيًا: {detected.url}
            </span>
          </div>
        )}

        <div className="space-y-1">
          <label
            htmlFor="quick-inbox-url"
            className="block text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]"
          >
            رابط مرفق (اختياري)
          </label>
          <input
            id="quick-inbox-url"
            type="url"
            dir="ltr"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            placeholder="https://..."
            className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-start text-[#111827] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          />
        </div>

        {/* Camera / Image Quick Attach */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleImagePick}
          className="hidden"
        />

        {imagePreviewUrl ? (
          <div className="relative overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-2 dark:border-[#262B38] dark:bg-[#1A1E28]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imagePreviewUrl}
              alt="معاينة الصورة الملتقطة"
              className="max-h-48 w-full rounded-xl object-contain"
            />
            <button
              type="button"
              onClick={() => {
                setImagePreviewUrl('');
                setPendingBlob(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              aria-label="إزالة الصورة"
              className="absolute top-3.5 end-3.5 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-black/65 text-white hover:bg-black/80"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={processingImage}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            >
              {processingImage ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
              )}
              <span>كاميرا / صورة سريعة</span>
              <ImageIcon className="h-3.5 w-3.5 opacity-60" />
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={saving || processingImage}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-base font-bold text-white shadow-sm hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4 shrink-0" />
          )}
          <span>حفظ في الوارد</span>
        </button>
      </form>
    </BottomSheet>
  );
}
