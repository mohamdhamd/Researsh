'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  FilePlus2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { AiReportStudioModal } from '@/components/ai/AiReportStudioModal';
import type { ConvertedReportPayload } from '@/lib/import-to-tiptap';
import {
  createReportLocalFirst,
  hydrateWorkspaceIntoDexie,
  useLiveUserFolders,
} from '@/lib/offline/repository';
import type { FolderItem, ReportStatus } from '@/types';

export function NewReportClient({
  initialFolders,
  dbError,
}: {
  initialFolders: FolderItem[];
  dbError: string | null;
}) {
  const router = useRouter();
  const { user, isOnline, showToast } = useAppContext();

  useEffect(() => {
    if (user?.id && initialFolders.length > 0) {
      void hydrateWorkspaceIntoDexie(user.id, initialFolders, []);
    }
  }, [user?.id, initialFolders]);

  const { folders } = useLiveUserFolders(user?.id, initialFolders);

  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState<string>('');
  const [status, setStatus] = useState<ReportStatus>('new');
  const [summary, setSummary] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [plainText, setPlainText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiStudioOpen, setAiStudioOpen] = useState(false);

  async function handleAiCreate(
    payload: ConvertedReportPayload & { folderId: string | null }
  ): Promise<boolean> {
    if (!user?.id) {
      showToast('يرجى تسجيل الدخول أولًا.', 'error');
      return false;
    }

    try {
      const created = await createReportLocalFirst({
        userId: user.id,
        title: payload.title,
        summary: payload.summary,
        structuredSummary: payload.structuredSummary ?? null,
        tags: payload.tags,
        status: payload.status,
        folderId: payload.folderId,
        contentJson: payload.contentJson,
        plainText: payload.plainText,
        references: payload.references,
        notes: payload.notes,
        attachments: payload.attachments,
        recallCards: payload.recallCards,
        personalDecision: payload.personalDecision ?? '',
      });

      setAiStudioOpen(false);
      showToast(
        isOnline
          ? 'تم إنشاء التقرير بالـ AI وجارٍ المزامنة.'
          : 'تم حفظ التقرير أوفلاين — سيُرفع عند عودة الاتصال.',
        'success'
      );
      router.push(`/reports/${encodeURIComponent(created.clientId)}`);
      return true;
    } catch {
      showToast('تعذر حفظ التقرير محليًا.', 'error');
      return false;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!user?.id) {
      setError('يرجى تسجيل الدخول أولًا.');
      return;
    }

    if (title.trim().length < 2) {
      setError('عنوان التقرير يجب أن لا يقل عن حرفين.');
      return;
    }

    const tags = Array.from(
      new Set(
        tagsRaw
          .split(/[,،]/)
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );

    setSubmitting(true);
    try {
      const created = await createReportLocalFirst({
        userId: user.id,
        title: title.trim(),
        folderId: folderId || null,
        status,
        summary: summary.trim(),
        tags,
        plainText,
      });

      showToast(
        isOnline
          ? 'تم إنشاء التقرير محليًا وجارٍ المزامنة مع الخادم.'
          : 'تم إنشاء التقرير وحفظه أوفلاين — سيُرفع عند عودة الإنترنت.',
        'success'
      );
      router.push(`/reports/${encodeURIComponent(created.clientId)}`);
    } catch {
      setError('تعذر حفظ التقرير محليًا.');
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]"
        >
          <ArrowRight className="h-4 w-4 ltr:rotate-180" />
          <span>العودة إلى المكتبة</span>
        </Link>

        <button
          type="button"
          onClick={() => setAiStudioOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 px-4 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>إنشاء بالـ AI</span>
        </button>
      </div>

      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-7 shadow-sm dark:border-[#262B38] dark:bg-[#12151C]">
        <h1 className="text-xl font-bold text-[#111827] dark:text-[#F3F4F6]">
          إنشاء تقرير بحثي جديد
        </h1>
        <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          أدخل البيانات الأساسية ومسودة النص — يعمل فورًا سواء كنت متصلًا أم أوفلاين.
        </p>

        {dbError && isOnline && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100">
            {dbError}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-100"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="report-title" className="block text-sm font-medium">
              عنوان التقرير *
            </label>
            <input
              id="report-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: دراسة مقارنة لكفاءة الطاقة في..."
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="report-folder" className="block text-sm font-medium">
                المجلد
              </label>
              <select
                id="report-folder"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                <option value="">بدون مجلد (غير مصنف)</option>
                {folders.map((folder) => (
                  <option key={folder.clientId} value={folder.clientId}>
                    {folder.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="report-status" className="block text-sm font-medium">
                حالة الدراسة
              </label>
              <select
                id="report-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ReportStatus)}
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                <option value="new">جديد</option>
                <option value="studying">قيد الدراسة</option>
                <option value="completed">مكتمل</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-summary" className="block text-sm font-medium">
              ملخص سريع
            </label>
            <textarea
              id="report-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="وصف مختصر لهدف التقرير وأبرز النتائج..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 text-base leading-relaxed outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-tags" className="block text-sm font-medium">
              الوسوم (مفصولة بفاصلة)
            </label>
            <input
              id="report-tags"
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="مثال: تغذية، جدوى اقتصادية، 2026"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-body" className="block text-sm font-medium">
              محتوى التقرير الأولي (يدعم العناوين والفقرات ويُحرر بالمحرر التفاعلي)
            </label>
            <textarea
              id="report-body"
              rows={6}
              value={plainText}
              onChange={(e) => setPlainText(e.target.value)}
              placeholder="اكتب مسودة البحث أو الصق النص المبدئي هنا..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 text-base leading-relaxed outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E5E7EB] px-5 text-sm font-medium hover:bg-[#F3F4F6] dark:border-[#262B38] dark:hover:bg-[#1A1E28]"
            >
              إلغاء
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-6 text-base font-semibold text-white shadow-sm hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FilePlus2 className="h-4 w-4" />
              )}
              <span>حفظ وإنشاء التقرير</span>
            </button>
          </div>
        </form>
      </div>

      <AiReportStudioModal
        open={aiStudioOpen}
        mode="create"
        folders={folders}
        onClose={() => setAiStudioOpen(false)}
        onConfirmCreate={handleAiCreate}
      />
    </div>
  );
}
