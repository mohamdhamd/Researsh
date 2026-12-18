'use client';

import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  BookOpen,
  Calculator,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  MessageSquareQuote,
  Palette,
  Quote,
  Redo2,
  Sigma,
  Table2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import {
  EDITOR_TEXT_COLORS,
  SEMANTIC_HIGHLIGHTS,
} from '@/lib/report-constants';
import type { CourseBlockKind } from '@/components/courses/blocks/course-extensions';

interface EditorToolbarProps {
  editor: Editor | null;
  onInsertImage?: () => void;
  onInsertCourseBlock?: (kind: CourseBlockKind) => void;
}

export function EditorToolbar({
  editor,
  onInsertImage,
  onInsertCourseBlock,
}: EditorToolbarProps) {
  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | null>(null);

  if (!editor) return null;

  const btnBase =
    'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold transition-colors';
  const inactive =
    'border-transparent bg-transparent text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]';
  const active =
    'border-[#0F766E]/30 bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]';

  return (
    <div className="sticky top-16 z-20 rounded-2xl border border-[#E5E7EB] bg-white/95 p-2 shadow-sm backdrop-blur-md dark:border-[#262B38] dark:bg-[#12151C]/95">
      <div className="flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          aria-label="تراجع"
          title="تراجع"
          className={`${btnBase} ${inactive} disabled:opacity-35`}
        >
          <Undo2 className="h-4 w-4 rtl:scale-x-[-1]" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          aria-label="إعادة"
          title="إعادة"
          className={`${btnBase} ${inactive} disabled:opacity-35`}
        >
          <Redo2 className="h-4 w-4 rtl:scale-x-[-1]" />
        </button>

        <span className="mx-1 h-6 w-px shrink-0 bg-[#E5E7EB] dark:bg-[#262B38]" />

        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 1 }).run()
          }
          aria-label="عنوان رئيسي H1"
          title="عنوان رئيسي H1"
          className={`${btnBase} ${
            editor.isActive('heading', { level: 1 }) ? active : inactive
          }`}
        >
          <Heading1 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 2 }).run()
          }
          aria-label="عنوان فرعي H2"
          title="عنوان فرعي H2"
          className={`${btnBase} ${
            editor.isActive('heading', { level: 2 }) ? active : inactive
          }`}
        >
          <Heading2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 3 }).run()
          }
          aria-label="عنوان فرعي H3"
          title="عنوان فرعي H3"
          className={`${btnBase} ${
            editor.isActive('heading', { level: 3 }) ? active : inactive
          }`}
        >
          <Heading3 className="h-4 w-4" />
        </button>

        <span className="mx-1 h-6 w-px shrink-0 bg-[#E5E7EB] dark:bg-[#262B38]" />

        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBold().run()}
          aria-label="عريض"
          title="عريض"
          className={`${btnBase} ${editor.isActive('bold') ? active : inactive}`}
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          aria-label="مائل"
          title="مائل"
          className={`${btnBase} ${editor.isActive('italic') ? active : inactive}`}
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          aria-label="تسطير"
          title="تسطير"
          className={`${btnBase} ${
            editor.isActive('underline') ? active : inactive
          }`}
        >
          <UnderlineIcon className="h-4 w-4" />
        </button>

        <span className="mx-1 h-6 w-px shrink-0 bg-[#E5E7EB] dark:bg-[#262B38]" />

        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            setOpenMenu((prev) => (prev === 'color' ? null : 'color'))
          }
          aria-label="لون النص"
          title="لون النص"
          className={`${btnBase} ${openMenu === 'color' ? active : inactive}`}
        >
          <Palette className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            setOpenMenu((prev) => (prev === 'highlight' ? null : 'highlight'))
          }
          aria-label="تمييز النص"
          title="تمييز النص"
          className={`${btnBase} ${
            openMenu === 'highlight' || editor.isActive('highlight')
              ? active
              : inactive
          }`}
        >
          <Highlighter className="h-4 w-4" />
        </button>

        <span className="mx-1 h-6 w-px shrink-0 bg-[#E5E7EB] dark:bg-[#262B38]" />

        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          aria-label="قائمة نقطية"
          title="قائمة نقطية"
          className={`${btnBase} ${
            editor.isActive('bulletList') ? active : inactive
          }`}
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          aria-label="قائمة مرقمة"
          title="قائمة مرقمة"
          className={`${btnBase} ${
            editor.isActive('orderedList') ? active : inactive
          }`}
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          aria-label="اقتباس"
          title="اقتباس"
          className={`${btnBase} ${
            editor.isActive('blockquote') ? active : inactive
          }`}
        >
          <Quote className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            editor.chain().focus().toggleCallout({ tone: 'info' }).run()
          }
          aria-label="صندوق تنبيه"
          title="صندوق تنبيه / معلومة"
          className={`${btnBase} px-2.5 gap-1.5 ${
            editor.isActive('callout') ? active : inactive
          }`}
        >
          <MessageSquareQuote className="h-4 w-4" />
          <span className="hidden sm:inline text-xs">صندوق</span>
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
          aria-label="إدراج جدول"
          title="إدراج جدول 3×3"
          className={`${btnBase} px-2.5 gap-1.5 ${
            editor.isActive('table') ? active : inactive
          }`}
        >
          <Table2 className="h-4 w-4" />
          <span className="hidden sm:inline text-xs">جدول</span>
        </button>

        {onInsertImage && (
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={onInsertImage}
            aria-label="إدراج صورة"
            title="إدراج صورة في التقرير"
            className={`${btnBase} px-2.5 gap-1.5 ${inactive}`}
          >
            <ImagePlus className="h-4 w-4" />
            <span className="hidden sm:inline text-xs">صورة</span>
          </button>
        )}
      </div>

      {/* Accounting & Educational Course Blocks Row (Lesson Editor only) */}
      {onInsertCourseBlock && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#E5E7EB] pt-2 dark:border-[#262B38]">
          <span className="px-1.5 text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
            عناصر الدرس:
          </span>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onInsertCourseBlock('formulaBlock')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:border-[#0F766E]/40 hover:bg-[#0F766E]/10 hover:text-[#0F766E] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:border-[#14B8A6]/40 dark:hover:text-[#14B8A6]"
          >
            <Sigma className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>معادلة</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onInsertCourseBlock('journalEntryBlock')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:border-[#0F766E]/40 hover:bg-[#0F766E]/10 hover:text-[#0F766E] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:border-[#14B8A6]/40 dark:hover:text-[#14B8A6]"
          >
            <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>قيد يومية</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onInsertCourseBlock('workedExampleBlock')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:border-[#0F766E]/40 hover:bg-[#0F766E]/10 hover:text-[#0F766E] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:border-[#14B8A6]/40 dark:hover:text-[#14B8A6]"
          >
            <Calculator className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>مثال محلول</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onInsertCourseBlock('financialTableBlock')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:border-[#0F766E]/40 hover:bg-[#0F766E]/10 hover:text-[#0F766E] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:border-[#14B8A6]/40 dark:hover:text-[#14B8A6]"
          >
            <Table2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>جدول مالي</span>
          </button>
        </div>
      )}

      {/* Curated Text Color Palette Row */}
      {openMenu === 'color' && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#E5E7EB] pt-2 dark:border-[#262B38]">
          <span className="px-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            لون النص:
          </span>
          {EDITOR_TEXT_COLORS.map((swatch) => (
            <button
              key={swatch.label}
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                if (swatch.color) {
                  editor.chain().focus().setColor(swatch.color).run();
                } else {
                  editor.chain().focus().unsetColor().run();
                }
                setOpenMenu(null);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-medium hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:hover:bg-[#242A38]"
            >
              <span
                className="h-3.5 w-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: swatch.previewHex }}
              />
              <span>{swatch.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Semantic Highlight Palette Row */}
      {openMenu === 'highlight' && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#E5E7EB] pt-2 dark:border-[#262B38]">
          <span className="px-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            تمييز دلالي:
          </span>
          {SEMANTIC_HIGHLIGHTS.map((item) => (
            <button
              key={item.color}
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .toggleHighlight({ color: item.color })
                  .run();
                setOpenMenu(null);
              }}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${item.swatchClass}`}
            >
              <span>{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              editor.chain().focus().unsetHighlight().run();
              setOpenMenu(null);
            }}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>إزالة</span>
          </button>
        </div>
      )}
    </div>
  );
}
