'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'research_pwa_install_dismissed_v1';

export function InstallPwaPrompt() {
  const { focusMode } = useAppContext();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') {
        return;
      }
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (isStandalone) {
        return;
      }

      const ua = navigator.userAgent.toLowerCase();
      const isIos = /iphone|ipad|ipod/.test(ua);
      const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua);
      if (isIos && isSafari) {
        setIosHint(true);
        setDismissed(false);
      }

      const handleBeforeInstall = (e: Event) => {
        e.preventDefault();
        setDeferredPrompt(e as BeforeInstallPromptEvent);
        setIosHint(false);
        setDismissed(false);
      };

      window.addEventListener('beforeinstallprompt', handleBeforeInstall);
      return () => {
        window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      };
    } catch {
      return;
    }
  }, []);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  }

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      dismiss();
    }
    setDeferredPrompt(null);
  }

  if (focusMode || dismissed || (!deferredPrompt && !iosHint)) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="تثبيت التطبيق"
      className="mx-auto mb-4 flex max-w-6xl items-center justify-between gap-3 rounded-2xl border border-[#0F766E]/25 bg-white p-3.5 shadow-xs dark:border-[#14B8A6]/30 dark:bg-[#12151C]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
          {iosHint ? (
            <Share className="h-5 w-5" />
          ) : (
            <Download className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
            تثبيت التطبيق على جهازك
          </p>
          <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
            {iosHint
              ? 'في Safari: اضغط زر المشاركة ثم اختر «إضافة إلى الشاشة الرئيسية» للعمل بدون إنترنت.'
              : 'ثبّت المفكرة للوصول الفوري وقراءة أبحاثك أوفلاين من الشاشة الرئيسية.'}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="min-h-11 rounded-xl bg-[#0F766E] px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            تثبيت
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="إخفاء إشعار التثبيت"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#9CA3AF]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
