'use client';

import React from 'react';
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { AlertTriangle, BookOpen, Film, Info, Lightbulb, Trash2 } from 'lucide-react';
import { CALLOUT_TONE_META, type CalloutTone } from '@/lib/report-constants';

const TONE_CLASSES: Record<
  CalloutTone,
  { wrapper: string; badge: string; icon: React.ComponentType<{ className?: string }> }
> = {
  info: {
    wrapper:
      'border-[#BAE6FD] border-s-[#0284C7] bg-[#F0F9FF] dark:border-sky-800/60 dark:border-s-sky-400 dark:bg-sky-950/35',
    badge: 'text-sky-800 dark:text-sky-200',
    icon: Info,
  },
  warning: {
    wrapper:
      'border-[#FDE68A] border-s-[#D97706] bg-[#FFFBEB] dark:border-amber-800/60 dark:border-s-amber-400 dark:bg-amber-950/35',
    badge: 'text-amber-800 dark:text-amber-200',
    icon: AlertTriangle,
  },
  key: {
    wrapper:
      'border-[#99F6E4] border-s-[#0F766E] bg-[#F0FDFA] dark:border-teal-800/60 dark:border-s-teal-400 dark:bg-teal-950/35',
    badge: 'text-teal-900 dark:text-teal-200',
    icon: Lightbulb,
  },
  example: {
    wrapper:
      'border-[#DDD6FE] border-s-[#7C3AED] bg-[#F5F3FF] dark:border-violet-800/60 dark:border-s-violet-400 dark:bg-violet-950/35',
    badge: 'text-violet-900 dark:text-violet-200',
    icon: BookOpen,
  },
  youtube_tip: {
    wrapper:
      'border-[#FBCFE8] border-s-[#DB2777] bg-[#FDF2F8] dark:border-pink-800/60 dark:border-s-pink-400 dark:bg-pink-950/35',
    badge: 'text-pink-900 dark:text-pink-200',
    icon: Film,
  },
};

const TONE_ORDER: CalloutTone[] = ['info', 'warning', 'key', 'example', 'youtube_tip'];

export function CalloutNodeView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const rawTone = String(node.attrs.tone ?? 'info');
  const tone: CalloutTone =
    rawTone === 'warning' ||
    rawTone === 'key' ||
    rawTone === 'example' ||
    rawTone === 'youtube_tip'
      ? rawTone
      : 'info';
  const style = TONE_CLASSES[tone];
  const Icon = style.icon;
  const isEditable = editor.isEditable;

  return (
    <NodeViewWrapper
      className={`my-4 rounded-xl border border-s-4 px-4 py-3 transition-colors ${style.wrapper}`}
    >
      <div
        contentEditable={false}
        className="mb-2 flex flex-wrap items-center justify-between gap-2 select-none"
      >
        <div className={`inline-flex items-center gap-1.5 text-xs font-bold ${style.badge}`}>
          <Icon className="h-4 w-4 shrink-0" />
          <span>{CALLOUT_TONE_META[tone].label}</span>
        </div>

        {isEditable && (
          <div className="flex items-center gap-1">
            {TONE_ORDER.map((candidate) => (
              <button
                key={candidate}
                type="button"
                onClick={() => updateAttributes({ tone: candidate })}
                className={`min-h-11 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                  tone === candidate
                    ? 'bg-black/10 font-bold text-[#111827] dark:bg-white/15 dark:text-white'
                    : 'text-[#4B5563] hover:bg-black/5 dark:text-[#9CA3AF] dark:hover:bg-white/10'
                }`}
              >
                {CALLOUT_TONE_META[candidate].label}
              </button>
            ))}
            <button
              type="button"
              onClick={deleteNode}
              aria-label="حذف الصندوق"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-rose-700 hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div dir="auto">
        <NodeViewContent className="min-w-0 space-y-1.5" />
      </div>
    </NodeViewWrapper>
  );
}
