'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Clock,
  Edit3,
  Film,
  Lightbulb,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { BottomSheet } from '@/components/BottomSheet';
import type { TeachingPrepItem } from '@/types';

export function TeachingPrepCard({
  prep,
  youtubeTarget,
  onSavePrep,
}: {
  prep: TeachingPrepItem;
  youtubeTarget: boolean;
  onSavePrep: (next: TeachingPrepItem, toastMsg: string) => Promise<void>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [hook, setHook] = useState(prep.hook ?? '');
  const [analogy, setAnalogy] = useState(prep.realLifeAnalogy ?? '');
  const [slidesText, setSlidesText] = useState(
    (prep.visualSlideIdeas ?? []).join('\n')
  );
  const [mistakesText, setMistakesText] = useState(
    (prep.commonMistakes ?? []).join('\n')
  );
  const [scriptNotes, setScriptNotes] = useState(prep.scriptNotes ?? '');
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    prep.estimatedMinutes ? String(prep.estimatedMinutes) : ''
  );
  const [saving, setSaving] = useState(false);

  const hasContent = Boolean(
    prep.hook?.trim() ||
      prep.realLifeAnalogy?.trim() ||
      (prep.visualSlideIdeas?.length ?? 0) > 0 ||
      (prep.commonMistakes?.length ?? 0) > 0 ||
      prep.scriptNotes?.trim() ||
      prep.estimatedMinutes
  );

  function openEdit() {
    setHook(prep.hook ?? '');
    setAnalogy(prep.realLifeAnalogy ?? '');
    setSlidesText((prep.visualSlideIdeas ?? []).join('\n'));
    setMistakesText((prep.commonMistakes ?? []).join('\n'));
    setScriptNotes(prep.scriptNotes ?? '');
    setEstimatedMinutes(
      prep.estimatedMinutes ? String(prep.estimatedMinutes) : ''
    );
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const mins = Number(estimatedMinutes.trim());
      const next: TeachingPrepItem = {
        hook: hook.trim() || undefined,
        realLifeAnalogy: analogy.trim() || undefined,
        visualSlideIdeas: slidesText
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
        commonMistakes: mistakesText
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
        scriptNotes: scriptNotes.trim() || undefined,
        estimatedMinutes:
          Number.isFinite(mins) && mins > 0 ? Math.round(mins) : undefined,
      };
      await onSavePrep(next, 'تم حفظ نوتس الشرح والتصوير ✓');
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-700 dark:bg-purple-400/15 dark:text-purple-300">
            <Film className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
              تجهيز الشرح والتصوير {youtubeTarget ? '(YouTube)' : ''}
            </h2>
            {prep.estimatedMinutes ? (
              <p className="inline-flex items-center gap-1 text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                <Clock className="h-3.5 w-3.5" />
                المدة التقديرية للحلقة: ~{prep.estimatedMinutes} دقيقة
              </p>
            ) : (
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                الخطاف الافتتاحي، الأمثلة الواقعية، والأخطاء الشائعة للحلقة.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={openEdit}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
        >
          <Edit3 className="h-4 w-4" />
          <span>{hasContent ? 'تعديل نوتس الشرح' : 'إضافة نوتس الشرح'}</span>
        </button>
      </div>

      {!hasContent ? (
        <div className="rounded-xl border border-dashed border-[#D1D5DB] p-4 text-center text-xs text-[#6B7280] dark:border-[#2E3545] dark:text-[#9CA3AF]">
          أضف الافتتاحية (Hook) والتشبيه العملي وأفكار الشرائح قبل تصوير الدرس.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {prep.hook && (
            <div className="rounded-xl border border-purple-200/80 bg-purple-50/50 p-3 dark:border-purple-900/40 dark:bg-purple-950/20">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-purple-800 dark:text-purple-200">
                <Sparkles className="h-3.5 w-3.5" />
                <span>الافتتاحية (Hook)</span>
              </div>
              <p dir="auto" className="text-xs leading-relaxed text-[#111827] dark:text-[#F3F4F6]">
                {prep.hook}
              </p>
            </div>
          )}

          {prep.realLifeAnalogy && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                <Lightbulb className="h-3.5 w-3.5" />
                <span>تشبيه واقعي مبسط</span>
              </div>
              <p dir="auto" className="text-xs leading-relaxed text-[#111827] dark:text-[#F3F4F6]">
                {prep.realLifeAnalogy}
              </p>
            </div>
          )}

          {(prep.visualSlideIdeas?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#1A1E28]">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                <Presentation className="h-3.5 w-3.5" />
                <span>أفكار الشرائح والرسوم</span>
              </div>
              <ul className="list-disc space-y-1 ps-4 text-xs text-[#374151] dark:text-[#D1D5DB]">
                {prep.visualSlideIdeas!.map((item, idx) => (
                  <li key={idx} dir="auto">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(prep.commonMistakes?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3 dark:border-rose-900/40 dark:bg-rose-950/20">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>أخطاء شائعة ننبّه عليها</span>
              </div>
              <ul className="list-disc space-y-1 ps-4 text-xs text-[#374151] dark:text-[#D1D5DB]">
                {prep.commonMistakes!.map((item, idx) => (
                  <li key={idx} dir="auto">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {prep.scriptNotes && (
            <div className="sm:col-span-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#1A1E28]">
              <p className="mb-1 text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                ملاحظات الإلقاء والسكريبت:
              </p>
              <p
                dir="auto"
                className="whitespace-pre-line text-xs leading-relaxed text-[#111827] dark:text-[#F3F4F6]"
              >
                {prep.scriptNotes}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Edit Modal */}
      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="تجهيز الشرح والتصوير"
        badge="YouTube Prep"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="prep-hook" className="block text-sm font-semibold">
              الافتتاحية (Hook أول 30 ثانية)
            </label>
            <textarea
              id="prep-hook"
              rows={2}
              value={hook}
              onChange={(e) => setHook(e.target.value)}
              placeholder="سؤال أو قصة تشد المشاهد من أول ثانية..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prep-analogy" className="block text-sm font-semibold">
              تشبيه واقعي من الحياة
            </label>
            <textarea
              id="prep-analogy"
              rows={2}
              value={analogy}
              onChange={(e) => setAnalogy(e.target.value)}
              placeholder="مثال: كافيه أو محل عصير لتبسيط التكاليف الثابتة والمتغيرة..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="prep-slides" className="block text-sm font-semibold">
                أفكار الشرائح (سطر لكل شريحة)
              </label>
              <textarea
                id="prep-slides"
                rows={3}
                value={slidesText}
                onChange={(e) => setSlidesText(e.target.value)}
                placeholder="رسم بياني للتعادل&#10;مقارنة قبل وبعد..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prep-mistakes" className="block text-sm font-semibold">
                أخطاء شائعة (سطر لكل خطأ)
              </label>
              <textarea
                id="prep-mistakes"
                rows={3}
                value={mistakesText}
                onChange={(e) => setMistakesText(e.target.value)}
                placeholder="الخلط بين هامش المساهمة ومجمل الربح..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="prep-mins" className="block text-sm font-semibold">
                المدة بالدقائق
              </label>
              <input
                id="prep-mins"
                type="number"
                min={1}
                max={300}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="12"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="prep-notes" className="block text-sm font-semibold">
                ملاحظات السكريبت / التقديم
              </label>
              <textarea
                id="prep-notes"
                rows={2}
                value={scriptNotes}
                onChange={(e) => setScriptNotes(e.target.value)}
                placeholder="نقاط ترتيب الشرح..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving ? 'جارٍ الحفظ...' : 'حفظ التجهيز'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </section>
  );
}
