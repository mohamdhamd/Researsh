import Link from 'next/link';
import { ArrowRight, FileQuestion } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center shadow-sm dark:border-[#262B38] dark:bg-[#12151C]">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
        <FileQuestion className="h-7 w-7" />
      </div>
      <h1 className="text-xl font-bold text-[#111827] dark:text-[#F3F4F6]">
        الصفحة غير موجودة
      </h1>
      <p className="mt-2 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
        تعذر العثور على الصفحة أو التقرير المطلوب، ربما تم نقله أو حذفه.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
      >
        <ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />
        <span>العودة إلى الرئيسية</span>
      </Link>
    </div>
  );
}
