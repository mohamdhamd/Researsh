'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';

interface FocusModeBackButtonProps {
  onExit: () => void;
  label?: string;
}

/**
 * Minimal, distraction-free floating back icon button shown at the top-start
 * corner in Zen Focus Reading Mode. Single tap returns to the full workspace.
 */
export function FocusModeBackButton({
  onExit,
  label = 'رجوع وإنهاء وضع التركيز',
}: FocusModeBackButtonProps) {
  return (
    <button
      type="button"
      onClick={onExit}
      aria-label={label}
      title={`${label} (Esc)`}
      className="fixed top-[calc(0.75rem+env(safe-area-inset-top))] start-3 sm:start-5 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E5E7EB]/90 bg-white/85 text-[#111827] shadow-sm backdrop-blur-md transition-all hover:bg-white hover:text-[#0F766E] hover:shadow-md active:scale-95 print:hidden dark:border-[#262B38]/90 dark:bg-[#12151C]/85 dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28] dark:hover:text-[#14B8A6]"
    >
      <ArrowRight className="h-5 w-5 ltr:rotate-180" />
    </button>
  );
}
