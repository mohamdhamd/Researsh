'use client';

import React, { useEffect, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Music,
  Plus,
  Upload,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import {
  cacheAttachmentForOffline,
  formatBytes,
  prepareLocalAttachmentFromFile,
  syncSingleAttachmentToR2,
} from '@/lib/offline/media-vault';
import type { AttachmentKind, ReportAttachmentItem } from '@/types';

function detectLinkKind(url: string): AttachmentKind {
  const lower = url.toLowerCase();
  if (
    lower.includes('youtube.com') ||
    lower.includes('youtu.be') ||
    lower.includes('vimeo.com') ||
    /\.(mp4|webm|ogg)(\?.*)?$/.test(lower)
  ) {
    return 'video_link';
  }
  if (/\.pdf(\?.*)?$/.test(lower)) {
    return 'pdf_link';
  }
  return 'image_link';
}

interface AddAttachmentSheetProps {
  open: boolean;
  userId: string;
  reportClientId: string;
  defaultTab?: 'file' | 'link';
  canInsertInlineImage?: boolean;
  onClose: () => void;
  onAdded: (
    attachment: ReportAttachmentItem,
    insertInlineImage: boolean
  ) => Promise<void>;
}

export function AddAttachmentSheet({
  open,
  userId,
  reportClientId,
  defaultTab = 'file',
  canInsertInlineImage = false,
  onClose,
  onAdded,
}: AddAttachmentSheetProps) {
  const { isOnline, showToast } = useAppContext();

  const [tab, setTab] = useState<'file' | 'link'>(defaultTab);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileTitle, setFileTitle] = useState('');
  const [fileCaption, setFileCaption] = useState('');
  const [insertInline, setInsertInline] = useState(canInsertInlineImage);

  const [linkUrl, setLinkUrl] = useState('');
  const [linkKind, setLinkKind] = useState<AttachmentKind>('image_link');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkCaption, setLinkCaption] = useState('');
  const [cacheNow, setCacheNow] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setTab(defaultTab);
      setInsertInline(canInsertInlineImage);
      setError(null);
      setUploadProgress(null);
    }
  }, [open, defaultTab, canInsertInlineImage]);

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const f = e.target.files?.[0];
    if (!f) return;
    setSelectedFile(f);
    if (!fileTitle) {
      setFileTitle(f.name.replace(/\.[^/.]+$/, ''));
    }
    e.target.value = '';
  }

  async function handleFileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedFile) {
      setError('يرجى اختيار صورة أو ملف PDF أو ملف صوتي.');
      return;
    }

    setSaving(true);
    setUploadProgress(null);
    try {
      let attachment = await prepareLocalAttachmentFromFile({
        userId,
        reportClientId,
        file: selectedFile,
        title: fileTitle,
        caption: fileCaption,
      });

      if (isOnline) {
        try {
          setUploadProgress(5);
          const syncRes = await syncSingleAttachmentToR2({
            userId,
            attachment,
            onProgress: (pct) => setUploadProgress(pct),
          });
          if (syncRes.uploaded && syncRes.r2Key) {
            attachment = { ...attachment, r2Key: syncRes.r2Key };
          } else if (syncRes.unconfigured) {
            showToast(
              'محفوظ على جهازك فقط — أضف مفاتيح R2 للمزامنة السحابية.',
              'info'
            );
          }
        } catch {
          showToast(
            'تم حفظ الملف أوفلاين على جهازك، وسيُرفع إلى R2 عند توفر الشبكة.',
            'info'
          );
        }
      }

      const shouldInsert =
        insertInline && attachment.kind === 'image';
      await onAdded(attachment, shouldInsert);

      setSelectedFile(null);
      setFileTitle('');
      setFileCaption('');
      setUploadProgress(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تجهيز الملف.');
    } finally {
      setSaving(false);
    }
  }

  async function handleLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanUrl = linkUrl.trim();
    if (!/^https?:\/\/.+/i.test(cleanUrl)) {
      setError('يرجى إدخال رابط صحيح يبدأ بـ http:// أو https://');
      return;
    }
    if (!linkTitle.trim()) {
      setError('عنوان المرفق مطلوب.');
      return;
    }

    const attachmentId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `att-${Date.now()}`;

    const attachment: ReportAttachmentItem = {
      id: attachmentId,
      kind: linkKind,
      title: linkTitle.trim(),
      caption: linkCaption.trim(),
      externalUrl: cleanUrl,
      createdAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      if (
        cacheNow &&
        isOnline &&
        (linkKind === 'image_link' || linkKind === 'pdf_link')
      ) {
        try {
          await cacheAttachmentForOffline({
            userId,
            reportClientId,
            attachment,
          });
        } catch {
          showToast(
            'تم حفظ الرابط، لكن تعذر تنزيل نسخته الأوفلاين تلقائيًا — يمكنك إعادة المحاولة من بطاقة المرفق.',
            'info'
          );
        }
      }

      await onAdded(attachment, insertInline && linkKind === 'image_link');
      setLinkUrl('');
      setLinkTitle('');
      setLinkCaption('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة الرابط.');
    } finally {
      setSaving(false);
    }
  }

  const isSelectedImage =
    selectedFile?.type.toLowerCase().startsWith('image/') ?? false;
  const isSelectedAudio =
    (selectedFile?.type.toLowerCase().startsWith('audio/') ||
      /\.(mp3|m4a|aac|ogg|wav|weba)$/i.test(selectedFile?.name ?? '')) ??
    false;

  return (
    <BottomSheet
      open={open}
      onClose={() => !saving && onClose()}
      title="إضافة مرفق أو رابط وسائط"
      maxWidthClass="sm:max-w-lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F3F4F6] p-1 dark:bg-[#1A1E28]">
          <button
            type="button"
            onClick={() => {
              setTab('file');
              setError(null);
            }}
            className={`min-h-11 rounded-lg px-2 text-xs sm:text-sm font-semibold transition-colors ${
              tab === 'file'
                ? 'bg-white text-[#111827] shadow-xs dark:bg-[#12151C] dark:text-[#F3F4F6]'
                : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            رفع صورة / PDF / صوت
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('link');
              setError(null);
            }}
            className={`min-h-11 rounded-lg px-2 text-xs sm:text-sm font-semibold transition-colors ${
              tab === 'link'
                ? 'bg-white text-[#111827] shadow-xs dark:bg-[#12151C] dark:text-[#F3F4F6]'
                : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            إضافة لينك ميديا
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs sm:text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {error}
          </p>
        )}

        {tab === 'file' ? (
          <form onSubmit={handleFileSubmit} className="space-y-3.5">
            <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-4 text-center transition-colors hover:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]">
              <Upload className="h-6 w-6 text-[#0F766E] dark:text-[#14B8A6]" />
              {selectedFile ? (
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                    {formatBytes(selectedFile.size)}
                    {isSelectedImage ? ' • سيتم ضغطها تلقائيًا قبل الحفظ' : ''}
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold">
                    اضغط لاختيار صورة أو PDF أو ملف صوتي (حتى 50MB)
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    يُحفظ فورًا أوفلاين على جهازك ويُرفع مباشرة إلى R2
                  </p>
                </div>
              )}
              <input
                type="file"
                accept="image/*,application/pdf,audio/*,.mp3,.m4a,.wav,.ogg"
                onChange={handleFileSelected}
                className="sr-only"
              />
            </label>

            <div className="space-y-1">
              <label htmlFor="att-file-title" className="block text-sm font-medium">
                عنوان المرفق
              </label>
              <input
                id="att-file-title"
                type="text"
                value={fileTitle}
                onChange={(e) => setFileTitle(e.target.value)}
                placeholder="مثال: رسم بياني لنسب التحويل"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="att-file-cap" className="block text-sm font-medium">
                وصف / ملخص (اختياري)
              </label>
              <textarea
                id="att-file-cap"
                rows={2}
                value={fileCaption}
                onChange={(e) => setFileCaption(e.target.value)}
                placeholder="ملاحظة مختصرة تساعدك في البحث أو القراءة السريعة..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            {isSelectedImage && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E7EB] px-3 text-sm dark:border-[#262B38]">
                <input
                  type="checkbox"
                  checked={insertInline}
                  onChange={(e) => setInsertInline(e.target.checked)}
                  className="h-5 w-5 accent-[#0F766E]"
                />
                <span>إدراج الصورة مباشرة داخل نص التقرير</span>
              </label>
            )}

            {uploadProgress !== null && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB] dark:bg-[#262B38]">
                  <div
                    className="h-full bg-[#0F766E] transition-all dark:bg-[#14B8A6]"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                  جاري الرفع المباشر إلى Cloudflare R2... {uploadProgress}%
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={saving || !selectedFile}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-base font-semibold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isSelectedImage ? (
                <ImageIcon className="h-4 w-4" />
              ) : isSelectedAudio ? (
                <Music className="h-4 w-4" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>حفظ المرفق</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleLinkSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label htmlFor="att-link-url" className="block text-sm font-medium">
                الرابط المباشر (صورة / PDF / فيديو YouTube) *
              </label>
              <input
                id="att-link-url"
                type="url"
                dir="ltr"
                required
                value={linkUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setLinkUrl(val);
                  if (val.startsWith('http')) {
                    setLinkKind(detectLinkKind(val));
                  }
                }}
                placeholder="https://..."
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-end dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="att-link-kind" className="block text-sm font-medium">
                  نوع الوسائط
                </label>
                <select
                  id="att-link-kind"
                  value={linkKind}
                  onChange={(e) => setLinkKind(e.target.value as AttachmentKind)}
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                >
                  <option value="image_link">رابط صورة</option>
                  <option value="pdf_link">رابط PDF</option>
                  <option value="video_link">رابط فيديو (YouTube/Vimeo/MP4)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="att-link-title" className="block text-sm font-medium">
                  العنوان *
                </label>
                <input
                  id="att-link-title"
                  type="text"
                  required
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  placeholder="اسم توضيحي للملف أو الفيديو"
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="att-link-cap" className="block text-sm font-medium">
                ملخص أوفلاين وملاحظات
              </label>
              <textarea
                id="att-link-cap"
                rows={2}
                value={linkCaption}
                onChange={(e) => setLinkCaption(e.target.value)}
                placeholder={
                  linkKind === 'video_link'
                    ? 'اكتب خلاصة الفيديو لتقرأها حتى عندما تكون أوفلاين...'
                    : 'وصف أو ملاحظة على الرابط...'
                }
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            {(linkKind === 'image_link' || linkKind === 'pdf_link') && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E7EB] px-3 text-sm dark:border-[#262B38]">
                <input
                  type="checkbox"
                  checked={cacheNow}
                  onChange={(e) => setCacheNow(e.target.checked)}
                  className="h-5 w-5 accent-[#0F766E]"
                />
                <span>تنزيل نسخة محفوظة أوفلاين الآن (عند توفر الإنترنت)</span>
              </label>
            )}

            {linkKind === 'image_link' && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E7EB] px-3 text-sm dark:border-[#262B38]">
                <input
                  type="checkbox"
                  checked={insertInline}
                  onChange={(e) => setInsertInline(e.target.checked)}
                  className="h-5 w-5 accent-[#0F766E]"
                />
                <span>إدراج الصورة مباشرة داخل نص التقرير</span>
              </label>
            )}

            <button
              type="submit"
              disabled={saving || !linkUrl.trim() || !linkTitle.trim()}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-base font-semibold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <Link2 className="h-4 w-4 hidden" />
              <span>حفظ الرابط في المرفقات</span>
            </button>
          </form>
        )}
      </div>
    </BottomSheet>
  );
}
