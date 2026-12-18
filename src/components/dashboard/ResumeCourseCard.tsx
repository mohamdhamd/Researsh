'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, GraduationCap } from 'lucide-react';
import { useLiveLastStudiedLesson } from '@/lib/offline/courses-repository';

export function ResumeCourseCard({
  userId,
}: {
  userId: string | undefined;
}) {
  const active = useLiveLastStudiedLesson(userId);
  if (!active) return null;

  const { course, lesson } = active;

  return (
    <section
      aria-label="استكمال آخر درس"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0F766E]/25 bg-[#0F766E]/[0.04] p-3.5 sm:px-5 sm:py-4 dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/[0.06]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
          style={{ backgroundColor: course.accentColor || '#0F766E' }}
        >
          <GraduationCap className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
              استكمال آخر درس
            </span>
            <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#9CA3AF]">
              {course.title}
            </span>
          </div>
          <p
            dir="auto"
            className="mt-0.5 truncate text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
          >
            {lesson.title}
          </p>
        </div>
      </div>

      <Link
        href={`/courses/${course.clientId}/lessons/${lesson.clientId}`}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0D9488] sm:text-sm dark:bg-[#14B8A6] dark:text-[#0B0D11]"
      >
        <span>متابعة الدرس</span>
        <ArrowLeft className="h-4 w-4 shrink-0 ltr:rotate-180" />
      </Link>
    </section>
  );
}
