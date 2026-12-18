'use client';

import React from 'react';
import { useAppContext } from '@/components/AppProviders';

export function MainContentFrame({ children }: { children: React.ReactNode }) {
  const { focusMode } = useAppContext();

  return (
    <main
      className={
        focusMode
          ? 'flex-1 min-w-0 px-4 py-4 sm:px-6 lg:px-8 pb-16'
          : 'flex-1 min-w-0 px-4 py-5 sm:px-6 lg:px-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10'
      }
    >
      {children}
    </main>
  );
}
