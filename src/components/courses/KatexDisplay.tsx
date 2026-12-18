'use client';

import React, { useMemo } from 'react';
import katex from 'katex';

export interface KatexDisplayProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

/**
 * Renders LaTeX mathematics completely offline via bundled `katex`.
 * Never crashes UI on malformed syntax; wraps horizontally on 360px viewports.
 */
export function KatexDisplay({
  latex,
  displayMode = true,
  className = '',
}: KatexDisplayProps) {
  const rendered = useMemo(() => {
    const clean = (latex ?? '').trim();
    if (!clean) return { html: '', error: false };
    try {
      const html = katex.renderToString(clean, {
        displayMode,
        throwOnError: false,
        strict: false,
        output: 'htmlAndMathml',
      });
      return { html, error: false };
    } catch {
      return { html: '', error: true };
    }
  }, [latex, displayMode]);

  if (!latex?.trim()) {
    return null;
  }

  if (rendered.error || !rendered.html) {
    return (
      <div
        dir="ltr"
        className={`overflow-x-auto rounded-xl bg-[#F9FAFB] px-3 py-2 text-center font-mono text-sm text-[#111827] dark:bg-[#1A1E28] dark:text-[#F3F4F6] ${className}`}
      >
        {latex}
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className={`overflow-x-auto py-1.5 text-center text-[#111827] dark:text-[#F3F4F6] ${className}`}
      dangerouslySetInnerHTML={{ __html: rendered.html }}
    />
  );
}
