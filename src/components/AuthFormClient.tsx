'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, BookOpenCheck, Loader2 } from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import type { AuthUser } from '@/types';

export function AuthFormClient({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const { setUser, showToast } = useAppContext();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === 'signup';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSignup && name.trim().length < 2) {
      setError('الاسم يجب أن لا يقل عن حرفين.');
      return;
    }
    if (!email.trim()) {
      setError('يرجى إدخال البريد الإلكتروني.');
      return;
    }
    if (password.length < (isSignup ? 6 : 1)) {
      setError(
        isSignup
          ? 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.'
          : 'يرجى إدخال كلمة المرور.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login';
      const payload = isSignup
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.user) {
        setError(data.error ?? 'تعذر إتمام الطلب. تحقق من البيانات وحاول مجددًا.');
        return;
      }

      setUser(data.user);
      showToast(
        isSignup ? 'تم إنشاء حسابك بنجاح.' : `مرحبًا بعودتك، ${data.user.name}.`,
        'success'
      );
      router.push('/');
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ثم أعد المحاولة.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-10rem)] w-full max-w-md items-center justify-center py-4">
      <div className="w-full rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-sm dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
            <BookOpenCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#111827] dark:text-[#F3F4F6]">
              {isSignup ? 'إنشاء حساب جديد' : 'تسجيل الدخول'}
            </h1>
            <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              {isSignup
                ? 'ابدأ حفظ تقاريرك ومجلداتك البحثية في مساحة خاصة.'
                : 'سجّل دخولك للوصول إلى تقاريرك ومجلداتك وملاحظاتك.'}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-100"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-name"
                className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
              >
                الاسم الكامل
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: د. أحمد محمود"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
            >
              البريد الإلكتروني
            </label>
            <input
              id="auth-email"
              type="email"
              dir="ltr"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-end text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
            >
              كلمة المرور
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSignup ? '6 أحرف على الأقل' : 'أدخل كلمة المرور'}
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11] dark:hover:bg-[#2DD4BF]"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>جاري التحقق...</span>
              </>
            ) : (
              <>
                <span>{isSignup ? 'إنشاء الحساب' : 'دخول إلى المفكرة'}</span>
                <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 border-t border-[#E5E7EB] pt-4 text-center text-sm text-[#6B7280] dark:border-[#262B38] dark:text-[#9CA3AF]">
          {isSignup ? (
            <>
              لديك حساب بالفعل؟{' '}
              <Link
                href="/login"
                className="font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
              >
                تسجيل الدخول
              </Link>
            </>
          ) : (
            <>
              مستخدم جديد؟{' '}
              <Link
                href="/signup"
                className="font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
              >
                أنشئ حسابًا جديدًا
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
