'use client';

import React, { useEffect, useState } from 'react';
import { Check, Edit3, Lightbulb, X } from 'lucide-react';

export interface PersonalDecisionCardProps {
  value: string;
  onSave: (nextValue: string) => Promise<void> | void;
}

export function PersonalDecisionCard({
  value,
  onSave,
}: PersonalDecisionCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft.trim());
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="personal-decision-heading"
      className="rounded-2xl border border-[#0F766E]/25 bg-[#F0FDFA]/80 p-4 shadow-sm sm:p-5 dark:border-[#14B8A6]/30 dark:bg-[#0F766E]/10"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/15 text-[#0F766E] dark:bg-[#14B8A6]/20 dark:text-[#14B8A6]">
            <Lightbulb className="h-4 w-4" />
          </span>
          <div>
            <h2
              id="personal-decision-heading"
              className="text-sm font-bold text-[#111827] sm:text-base dark:text-[#F3F4F6]"
            >
              الخلاصة العملية والقرار
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              ما الذي ستنفذه أو تتذكره بعد قراءة هذا التقرير؟ (قابل للتعديل في أي وقت)
            </p>
          </div>
        </div>

        {!editing && (
          <button
            type="button"
            onClick={() => {
              setDraft(value);
              setEditing(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-white px-3 text-xs font-semibold text-[#0F766E] hover:bg-[#F0FDFA] dark:border-[#14B8A6]/35 dark:bg-[#12151C] dark:text-[#14B8A6] dark:hover:bg-[#1A1E28]"
          >
            <Edit3 className="h-3.5 w-3.5 shrink-0" />
            <span>{value.trim() ? 'تعديل القرار' : 'إضافة خلاصة عملية'}</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="space-y-3">
          <textarea
            dir="auto"
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="مثال: سأعتمد على الفكرة (أ) في المشروع القادم لأنها أقل تكلفة وأسرع تنفيذًا..."
            className="w-full rounded-xl border border-[#0F766E]/35 bg-white p-3 text-base leading-relaxed text-[#111827] focus:border-[#0F766E] focus:outline-none dark:border-[#14B8A6]/40 dark:bg-[#12151C] dark:text-[#F3F4F6]"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(value);
                setEditing(false);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm font-medium text-[#4B5563] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <X className="h-4 w-4 shrink-0" />
              <span>إلغاء</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>حفظ الخلاصة</span>
            </button>
          </div>
        </div>
      ) : value.trim() ? (
        <p
          dir="auto"
          className="whitespace-pre-wrap rounded-xl bg-white/85 px-3.5 py-3 text-sm leading-7 text-[#111827] sm:text-base dark:bg-[#12151C]/80 dark:text-[#F3F4F6]"
        >
          {value}
        </p>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="flex min-h-12 w-full items-center justify-center rounded-xl border border-dashed border-[#0F766E]/35 bg-white/60 px-4 py-3 text-sm text-[#4B5563] hover:border-[#0F766E] hover:text-[#0F766E] dark:border-[#14B8A6]/35 dark:bg-[#12151C]/50 dark:text-[#9CA3AF] dark:hover:text-[#14B8A6]"
        >
          اضغط هنا لكتابة قرارك العملي أو خلاصتك الشخصية من هذا البحث...
        </button>
      )}
    </section>
  );
}
