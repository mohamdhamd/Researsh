'use client';

import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  Copy,
  Eraser,
  FileDown,
  Heading1,
  Heading2,
  Heading3,
  Link2,
  List,
  MessageSquareQuote,
  Palette,
  Sparkles,
  StickyNote,
  Volume2,
  X,
} from 'lucide-react';
import {
  EDITOR_TEXT_COLORS,
  SEMANTIC_HIGHLIGHTS,
} from '@/lib/report-constants';

export interface SelectionSnapshot {
  text: string;
  from: number;
  to: number;
}

interface MobileSelectionDockProps {
  selection: SelectionSnapshot | null;
  isEditing: boolean;
  editor: Editor | null;
  onDismiss: () => void;
  onCopyForAI: (snap: SelectionSnapshot) => void;
  onCopyPlain: (snap: SelectionSnapshot) => void;
  onAddNote: (snap: SelectionSnapshot) => void;
  onAttachRef: (snap: SelectionSnapshot) => void;
  onQuickHighlight: (snap: SelectionSnapshot, color: string | null) => void;
  onExportSelectionPdf?: (snap: SelectionSnapshot) => void;
  onListenSelection?: (snap: SelectionSnapshot) => void;
}

export function MobileSelectionDock({
  selection,
  isEditing,
  editor,
  onDismiss,
  onCopyForAI,
  onCopyPlain,
  onAddNote,
  onAttachRef,
  onQuickHighlight,
  onExportSelectionPdf,
  onListenSelection,
}: MobileSelectionDockProps) {
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [showTextColors, setShowTextColors] = useState(false);

  // Track mobile virtual keyboard height via visualViewport so dock floats above the keyboard cleanly
  useEffect(() => {
    if (!selection) return;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) {
      setKeyboardOffset(0);
      return;
    }

    const syncViewport = () => {
      const occluded = Math.max(
        0,
        Math.round(window.innerHeight - (vv.height + vv.offsetTop))
      );
      setKeyboardOffset(occluded);
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [selection]);

  useEffect(() => {
    if (!isEditing) {
      setShowTextColors(false);
    }
  }, [isEditing]);

  if (!selection || !selection.text.trim()) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="أدوات النص المحدد"
      style={{ bottom: `${keyboardOffset}px` }}
      className="fixed inset-x-0 z-50 flex justify-center pointer-events-none lg:px-4"
    >
      <div className="pointer-events-auto w-full lg:mb-4 lg:max-w-3xl rounded-t-2xl lg:rounded-2xl border-t lg:border border-[#E5E7EB] bg-white/95 dark:border-[#262B38] dark:bg-[#12151C]/95 backdrop-blur-md shadow-2xl px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
        {/* Selected snippet preview & close */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <p className="truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            المحدد: <span className="font-semibold text-[#111827] dark:text-[#F3F4F6]">«{selection.text}»</span>
          </p>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={onDismiss}
            aria-label="إغلاق شريط التحديد"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Row 1: Primary Study & AI Actions (always available in Read & Edit modes) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onCopyForAI(selection)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">نسخ للـ AI</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onAddNote(selection)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <StickyNote className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="whitespace-nowrap">إضافة ملاحظة</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onAttachRef(selection)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <Link2 className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            <span className="whitespace-nowrap">ربط بمصدر</span>
          </button>

          {onListenSelection && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => onListenSelection(selection)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 px-3 text-xs sm:text-sm font-semibold text-[#0F766E] hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
            >
              <Volume2 className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">استماع</span>
            </button>
          )}

          {onExportSelectionPdf && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => onExportSelectionPdf(selection)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 px-3 text-xs sm:text-sm font-semibold text-[#0F766E] hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
            >
              <FileDown className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">تصدير PDF</span>
            </button>
          )}

          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onCopyPlain(selection)}
            aria-label="نسخ النص المحدد"
            title="نسخ عادي"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>

        {/* Row 2: Read Mode Quick Highlight OR Edit Mode Formatting Pills */}
        {!isEditing ? (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
            {SEMANTIC_HIGHLIGHTS.map((item) => (
              <button
                key={item.color}
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => onQuickHighlight(selection, item.color)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98] ${item.swatchClass}`}
              >
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            ))}

            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => onQuickHighlight(selection, null)}
              aria-label="إزالة التمييز"
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-medium text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">إزالة التمييز</span>
            </button>
          </div>
        ) : (
          editor && (
            <div className="space-y-1.5 pt-0.5">
              {showTextColors && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {EDITOR_TEXT_COLORS.map((swatch) => (
                    <button
                      key={swatch.label}
                      type="button"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const chain = editor
                          .chain()
                          .focus()
                          .setTextSelection({
                            from: selection.from,
                            to: selection.to,
                          });
                        if (swatch.color) {
                          chain.setColor(swatch.color).run();
                        } else {
                          chain.unsetColor().run();
                        }
                        setShowTextColors(false);
                      }}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-medium dark:border-[#262B38] dark:bg-[#1A1E28]"
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: swatch.previewHex }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setTextSelection({ from: selection.from, to: selection.to })
                      .toggleHeading({ level: 1 })
                      .run()
                  }
                  aria-label="H1"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <Heading1 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setTextSelection({ from: selection.from, to: selection.to })
                      .toggleHeading({ level: 2 })
                      .run()
                  }
                  aria-label="H2"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <Heading2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setTextSelection({ from: selection.from, to: selection.to })
                      .toggleHeading({ level: 3 })
                      .run()
                  }
                  aria-label="H3"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <Heading3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setTextSelection({ from: selection.from, to: selection.to })
                      .toggleBold()
                      .run()
                  }
                  aria-label="عريض"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <Bold className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => setShowTextColors((prev) => !prev)}
                  aria-label="لون النص"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <Palette className="h-4 w-4" />
                </button>
                {SEMANTIC_HIGHLIGHTS.map((item) => (
                  <button
                    key={item.color}
                    type="button"
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => onQuickHighlight(selection, item.color)}
                    aria-label={item.label}
                    title={item.label}
                    className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border ${item.swatchClass}`}
                  >
                    <span className="text-[11px] font-bold px-1.5 whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setTextSelection({ from: selection.from, to: selection.to })
                      .toggleBulletList()
                      .run()
                  }
                  aria-label="قائمة"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setTextSelection({ from: selection.from, to: selection.to })
                      .toggleCallout({ tone: 'info' })
                      .run()
                  }
                  aria-label="صندوق تنبيه"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <MessageSquareQuote className="h-4 w-4" />
                </button>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
