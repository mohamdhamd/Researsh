'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, WifiOff } from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';

export function OfflineAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, authReady, isOnline } = useAppContext();

  useEffect(() => {
    if (authReady && !user) {
      router.replace('/login');
    }
  }, [authReady, user, router]);

  if (!authReady) {
    return (
      <div className="mx-auto flex min-h-[50dvh] max-w-md flex-col items-center justify-center gap-3 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
        <Loader2 className="h-6 w-6 animate-spin text-[#0F766E] dark:text-[#14B8A6]" />
        <span>جاري تحميل مكتبة الأبحاث المحلية...</span>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="mx-auto mb-4 flex max-w-6xl items-center gap-2.5 rounded-2xl border border-[#D1D5DB] bg-[#F3F4F6] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
        >
          <WifiOff className="h-4 w-4 shrink-0 text-[#6B7280] dark:text-[#9CA3AF]" />
          <span>
            وضع الأوفلاين — يمكنك القراءة والبحث والتعديل وإضافة الملاحظات
            كالمعتاد، وستُرفع التعديلات تلقائيًا عند عودة الإنترنت.
          </span>
        </div>
      )}
      {children}
    </>
  );
}
