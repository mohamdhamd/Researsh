'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  badge?: string;
  maxWidthClass?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  badge,
  maxWidthClass = 'sm:max-w-lg',
  headerAction,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        className={`flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#E5E7EB] bg-white text-[#111827] shadow-2xl sm:rounded-2xl dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6] ${maxWidthClass}`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-[#D1D5DB] dark:bg-[#374151] sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5 dark:border-[#262B38]">
          <div className="min-w-0 flex-1">
            {badge && (
              <span className="mb-1 inline-block rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                {badge}
              </span>
            )}
            <h3 className="m-0 text-base font-bold leading-snug text-[#111827] dark:text-[#F3F4F6] sm:text-lg">
              {title}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerAction}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] transition-colors hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:bg-[#232936]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {children}
        </div>
      </div>
    </div>
  );
}
