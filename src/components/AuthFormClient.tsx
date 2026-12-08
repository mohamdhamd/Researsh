'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  BookOpenCheck,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import type { AuthUser } from '@/types';

const USERNAME_HINT_REGEX = /^[a-z0-9._-]{3,24}$/;

export function AuthFormClient({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const { setUser, showToast } = useAppContext();

  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === 'signup';
  const normalizedUsername = username.trim().toLowerCase();
  const usernameValidOrEmpty =
    !normalizedUsername || USERNAME_HINT_REGEX.test(normalizedUsername);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSignup) {
      if (!USERNAME_HINT_REGEX.test(normalizedUsername)) {
        setError(
          'اسم المستخدم يجب أن يكون 3 إلى 24 حرفًا إنجليزيًا أو رقمًا أو (. _ -) بدون مسافات.'
        );
        return;
      }
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('صيغة البريد الإلكتروني غير صحيحة.');
        return;
      }
    } else if (!identifier.trim()) {
      setError('يرجى إدخال اسم المستخدم أو البريد الإلكتروني.');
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
        ? {
            username: normalizedUsername,
            ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
            ...(name.trim() ? { name: name.trim() } : {}),
            password,
          }
        : {
            identifier: identifier.trim().toLowerCase(),
            password,
          };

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
        isSignup
          ? 'تم إنشاء حسابك بنجاح.'
          : `مرحبًا بعودتك، ${data.user.name}.`,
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
                ? 'ابدأ بحفظ تقاريرك ومراجعتها من أي جهاز في ثوانٍ.'
                : 'ادخل باسم المستخدم أو البريد الإلكتروني للوصول لمكتبتك.'}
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
          {!isSignup ? (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-identifier"
                className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
              >
                اسم المستخدم أو البريد الإلكتروني
              </label>
              <input
                id="auth-identifier"
                type="text"
                dir="ltr"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="مثال: mohamed_h أو name@gmail.com"
                className="min-h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-start text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
              />
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-username"
                  className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
                >
                  اسم المستخدم (مطلوب)
                </label>
                <input
                  id="auth-username"
                  type="text"
                  dir="ltr"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="mohamed_h"
                  className={`min-h-12 w-full rounded-xl border bg-white px-3.5 text-base text-start text-[#111827] outline-none transition-colors focus:ring-2 dark:bg-[#1A1E28] dark:text-[#F3F4F6] ${
                    usernameValidOrEmpty
                      ? 'border-[#D1D5DB] focus:border-[#0F766E] focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:focus:border-[#14B8A6]'
                      : 'border-amber-400 focus:border-amber-500 focus:ring-amber-500/20'
                  }`}
                />
                <p
                  className={`text-xs ${
                    usernameValidOrEmpty
                      ? 'text-[#6B7280] dark:text-[#9CA3AF]'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  حروف إنجليزية وأرقام فقط، بدون مسافات — للدخول السريع
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
                >
                  البريد الإلكتروني / Gmail (اختياري)
                </label>
                <input
                  id="auth-email"
                  type="email"
                  dir="ltr"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="min-h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-start text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
                />
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  تقدر تضيفه دلوقتي أو بعدين، وينفع تسجل دخول بيه أو باسم المستخدم
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-name"
                  className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
                >
                  الاسم المعروض (اختياري)
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: د. محمد حمد"
                  className="min-h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-[#111827] dark:text-[#E5E7EB]"
            >
              كلمة المرور
            </label>
            <div className="relative flex items-center">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignup ? '6 أحرف على الأقل' : 'أدخل كلمة المرور'}
                className="min-h-12 w-full rounded-xl border border-[#D1D5DB] bg-white pe-12 ps-3.5 text-base text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute end-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:bg-[#232936] dark:hover:text-[#F3F4F6]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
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
