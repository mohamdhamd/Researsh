'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  X,
} from 'lucide-react';
import { BottomSheet } from '@/components/BottomSheet';
import { AudioMiniPlayer } from '@/components/audio/AudioMiniPlayer';
import { AudioStudioModal } from '@/components/audio/AudioStudioModal';
import { QuickCaptureModal } from '@/components/inbox/QuickCaptureModal';
import { AudioPlayerProvider } from '@/context/AudioPlayerContext';
import {
  getCachedUserMeta,
  getLastSyncedAtMeta,
  setCachedUserMeta,
} from '@/lib/offline/db';
import {
  clearSensitiveIndexedDbData,
  getQueuedChangesCount,
  useLiveUserFolders,
  useOpenInboxCount,
  usePendingSyncCount,
} from '@/lib/offline/repository';
import { runFullSync, subscribeSyncResults } from '@/lib/offline/sync-engine';
import type { AuthUser, FolderItem } from '@/types';

type ThemeMode = 'light' | 'dark';
export type SyncBadgeState = 'offline' | 'syncing' | 'pending' | 'synced';

interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
  onRetry?: () => void;
}

interface AppContextValue {
  user: AuthUser | null;
  authReady: boolean;
  setUser: (next: AuthUser | null) => void;
  logout: () => Promise<void>;
  theme: ThemeMode;
  toggleTheme: () => void;
  isOnline: boolean;
  isRefreshing: boolean;
  syncStatus: SyncBadgeState;
  pendingCount: number;
  lastSyncedAt: string | null;
  syncNow: (forceFullPull?: boolean) => Promise<void>;
  showToast: (
    message: string,
    tone?: ToastItem['tone'],
    onRetry?: () => void
  ) => void;
  sidebarFolders: FolderItem[];
  setSidebarFolders: (folders: FolderItem[]) => void;
  openQuickCapture: () => void;
  openInboxCount: number;
  focusMode: boolean;
  setFocusMode: (next: boolean) => void;
  toggleFocusMode: () => void;
}

const CACHED_USER_KEY = 'research_cached_user_v1';
const THEME_KEY = 'research_theme_v1';

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({
  initialUser,
  children,
}: {
  initialUser: AuthUser | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [user, setUserState] = useState<AuthUser | null>(initialUser);
  const [authReady, setAuthReady] = useState<boolean>(Boolean(initialUser));
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [fallbackSidebarFolders, setFallbackSidebarFolders] = useState<FolderItem[]>([]);

  // Auth & Logout guard modals
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false);
  const [reloginPassword, setReloginPassword] = useState('');
  const [reloginError, setReloginError] = useState<string | null>(null);
  const [reloginLoading, setReloginLoading] = useState(false);

  const [logoutWarningCount, setLogoutWarningCount] = useState<number | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  const toggleFocusMode = useCallback(() => {
    setFocusMode((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!focusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      setFocusMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusMode]);

  const pendingCount = usePendingSyncCount(user?.id);
  const openInboxCount = useOpenInboxCount(user?.id);
  const { folders: liveFolders } = useLiveUserFolders(
    user?.id,
    fallbackSidebarFolders
  );

  const openQuickCapture = useCallback(() => {
    setQuickCaptureOpen(true);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      tone: ToastItem['tone'] = 'info',
      onRetry?: () => void
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone, onRetry }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5000);
    },
    []
  );

  const setUser = useCallback((next: AuthUser | null) => {
    setUserState(next);
    setAuthReady(true);
    void setCachedUserMeta(next);
    try {
      if (next) {
        localStorage.setItem(CACHED_USER_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(CACHED_USER_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Resolve cached user on mount (supports offline launch when cookie is absent or browser reopened offline)
  useEffect(() => {
    let active = true;
    async function initUserAndCache() {
      if (initialUser) {
        await setCachedUserMeta(initialUser);
        const synced = await getLastSyncedAtMeta(initialUser.id);
        if (active) {
          setUserState(initialUser);
          setLastSyncedAt(synced);
          setAuthReady(true);
        }
        try {
          localStorage.setItem(CACHED_USER_KEY, JSON.stringify(initialUser));
        } catch {
          // Ignore storage errors
        }
        return;
      }

      const dexieUser = await getCachedUserMeta();
      let resolved: AuthUser | null = dexieUser;
      if (!resolved) {
        try {
          const ls = localStorage.getItem(CACHED_USER_KEY);
          if (ls) resolved = JSON.parse(ls) as AuthUser;
        } catch {
          // Ignore malformed cache
        }
      }

      if (resolved) {
        const queued = await getQueuedChangesCount(resolved.id);
        const offlineNow =
          typeof navigator !== 'undefined' && !navigator.onLine;
        // Unlock local library when offline OR when user still has unsynced edits waiting for re-login
        if (offlineNow || queued > 0) {
          const synced = await getLastSyncedAtMeta(resolved.id);
          if (active) {
            setUserState(resolved);
            setLastSyncedAt(synced);
            setAuthReady(true);
            if (!offlineNow && queued > 0) {
              setSessionExpiredOpen(true);
            }
          }
          return;
        }
      }

      if (active) {
        setUserState(null);
        setAuthReady(true);
      }
    }

    void initUserAndCache();
    return () => {
      active = false;
    };
  }, [initialUser]);

  // Restore light/dark theme
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') {
        setTheme(saved);
        document.documentElement.classList.toggle('dark', saved === 'dark');
        return;
      }
      const prefersDark = window.matchMedia(
        '(prefers-color-scheme: dark)'
      ).matches;
      const resolved: ThemeMode = prefersDark ? 'dark' : 'light';
      setTheme(resolved);
      document.documentElement.classList.toggle('dark', resolved === 'dark');
    } catch {
      // Fallback light
    }
  }, []);

  // Register Service Worker cleanly for offline App Shell & assets
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      })
      .catch(() => {
        // Silent in dev or unsupported private browsing
      });
  }, []);

  const syncNow = useCallback(
    async (forceFullPull = true) => {
      if (!user) return;
      if (isRefreshing) return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        showToast(
          'أنت غير متصل بالإنترنت — تعديلاتك محفوظة محليًا.',
          'info',
          () => void syncNow(forceFullPull)
        );
        return;
      }

      setIsRefreshing(true);
      const result = await runFullSync({
        forceFullPull,
        userId: user.id,
      });
      setIsRefreshing(false);

      if (result.ok) {
        setLastSyncedAt(result.serverTime);
        router.refresh();
        if (result.conflicts.length > 0) {
          showToast(
            `تمت المزامنة مع حفظ ${result.conflicts.length} نسخة متعارضة دون حذف أي تعديلات.`,
            'info'
          );
        } else {
          showToast('تم تحديث ومزامنة البيانات بنجاح', 'success');
        }
        return;
      }

      if (result.reason === 'unauthorized') {
        setSessionExpiredOpen(true);
        return;
      }

      if (result.reason === 'offline') {
        showToast(result.message, 'info', () => void syncNow(forceFullPull));
        return;
      }

      if (result.reason !== 'busy') {
        showToast(result.message, 'error', () => void syncNow(forceFullPull));
      }
    },
    [isRefreshing, router, showToast, user]
  );

  // Listen to background sync results (e.g., debounced background sync after edits)
  useEffect(() => {
    const unsubscribe = subscribeSyncResults((result) => {
      if (result.ok) {
        setLastSyncedAt(result.serverTime);
        if (result.conflicts.length > 0) {
          showToast(
            `تنبيه تعارض: تم حفظ نسخة أمان بعنوان «${result.conflicts[0].title}» دون فقدان بيانات.`,
            'info'
          );
        }
      } else if (result.reason === 'unauthorized') {
        setSessionExpiredOpen(true);
      }
    });
    return unsubscribe;
  }, [showToast]);

  // Network online/offline + visibilitychange auto-sync listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      if (user) {
        void runFullSync({ forceFullPull: false, userId: user.id });
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine &&
        user
      ) {
        void runFullSync({ forceFullPull: false, userId: user.id });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user]);

  // Perform initial background delta sync on authenticated online mount
  useEffect(() => {
    if (!user || typeof navigator === 'undefined' || !navigator.onLine) return;
    void runFullSync({ forceFullPull: false, userId: user.id });
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const performConfirmedLogout = useCallback(async () => {
    setLogoutBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed even if offline
    }
    await clearSensitiveIndexedDbData();
    setUser(null);
    setFallbackSidebarFolders([]);
    setLastSyncedAt(null);
    setLogoutWarningCount(null);
    setLogoutBusy(false);
    showToast('تم تسجيل الخروج ومسح البيانات المحلية الحساسة.', 'info');
    router.push('/login');
    router.refresh();
  }, [router, setUser, showToast]);

  const logout = useCallback(async () => {
    const queued = await getQueuedChangesCount(user?.id);
    if (queued > 0) {
      setLogoutWarningCount(queued);
      return;
    }
    await performConfirmedLogout();
  }, [performConfirmedLogout, user?.id]);

  async function handleSyncAndLogout() {
    if (!user) return;
    setLogoutBusy(true);
    const result = await runFullSync({ forceFullPull: false, userId: user.id });
    if (result.ok) {
      await performConfirmedLogout();
      return;
    }
    setLogoutBusy(false);
    showToast(
      result.reason === 'offline'
        ? 'لا يوجد اتصال لإكمال المزامنة قبل الخروج.'
        : result.message,
      'error'
    );
  }

  async function handleReloginSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !reloginPassword || reloginLoading) return;
    setReloginError(null);
    setReloginLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: user.username || user.email || '',
          password: reloginPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setReloginError(data.error ?? 'كلمة المرور غير صحيحة.');
        setReloginLoading(false);
        return;
      }

      setUser(data.user);
      setSessionExpiredOpen(false);
      setReloginPassword('');
      setReloginLoading(false);
      showToast('تم تجديد الجلسة وجارٍ مزامنة تعديلاتك المحفوظة.', 'success');
      void syncNow(false);
    } catch {
      setReloginError('تعذر الاتصال بالخادم.');
      setReloginLoading(false);
    }
  }

  const syncStatus: SyncBadgeState = !isOnline
    ? 'offline'
    : isRefreshing
    ? 'syncing'
    : pendingCount > 0
    ? 'pending'
    : 'synced';

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authReady,
      setUser,
      logout,
      theme,
      toggleTheme,
      isOnline,
      isRefreshing,
      syncStatus,
      pendingCount,
      lastSyncedAt,
      syncNow,
      showToast,
      sidebarFolders: liveFolders,
      setSidebarFolders: setFallbackSidebarFolders,
      openQuickCapture,
      openInboxCount,
      focusMode,
      setFocusMode,
      toggleFocusMode,
    }),
    [
      user,
      authReady,
      setUser,
      logout,
      theme,
      toggleTheme,
      isOnline,
      isRefreshing,
      syncStatus,
      pendingCount,
      lastSyncedAt,
      syncNow,
      showToast,
      liveFolders,
      openQuickCapture,
      openInboxCount,
      focusMode,
      toggleFocusMode,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      <AudioPlayerProvider>
        {children}
        <AudioMiniPlayer />
        <AudioStudioModal />
        <QuickCaptureModal
          open={quickCaptureOpen}
          onClose={() => setQuickCaptureOpen(false)}
        />
      </AudioPlayerProvider>

      {/* Re-Login Modal on 401 Expiry (Preserves ALL IndexedDB edits!) */}
      <BottomSheet
        open={sessionExpiredOpen}
        onClose={() => !reloginLoading && setSessionExpiredOpen(false)}
        title="انتهت الجلسة — جدّد الدخول"
      >
        <form onSubmit={handleReloginSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              انتهت الجلسة — سجل دخولك لمزامنة تعديلاتك المحفوظة. جميع أبحاثك
              وتعديلاتك محفوظة محليًا بأمان ولن تُفقد.
            </span>
          </div>

          {reloginError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
              {reloginError}
            </p>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              اسم المستخدم / البريد الإلكتروني
            </label>
            <p dir="ltr" className="text-sm font-semibold text-end">
              {user?.username ? `@${user.username}` : user?.email}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="relogin-pass" className="block text-sm font-medium">
              كلمة المرور
            </label>
            <input
              id="relogin-pass"
              type="password"
              required
              value={reloginPassword}
              onChange={(e) => setReloginPassword(e.target.value)}
              placeholder="أدخل كلمة المرور لإعادة المزامنة"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={reloginLoading}
              onClick={() => setSessionExpiredOpen(false)}
              className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              متابعة أوفلاين
            </button>
            <button
              type="submit"
              disabled={reloginLoading || !reloginPassword}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {reloginLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>دخول ومزامنة</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Logout Safety Warning if Unsynced Edits Exist */}
      <BottomSheet
        open={logoutWarningCount !== null}
        onClose={() => !logoutBusy && setLogoutWarningCount(null)}
        title="تعديلات لم تُرفع للسيرفر بعد!"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              عندك <strong>{logoutWarningCount}</strong> تعديلات محلية لم تُرفع
              للسيرفر بعد! إذا خرجت الآن قد تفقد التعديلات غير المتزامنة.
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={logoutBusy}
              onClick={handleSyncAndLogout}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {logoutBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>مزامنة التعديلات ثم الخروج بأمان</span>
            </button>

            <button
              type="button"
              disabled={logoutBusy}
              onClick={performConfirmedLogout}
              className="min-h-11 w-full rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
            >
              تسجيل الخروج وحذف البيانات المحلية
            </button>

            <button
              type="button"
              disabled={logoutBusy}
              onClick={() => setLogoutWarningCount(null)}
              className="min-h-11 w-full rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              إلغاء والبقاء
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Accessible toast region with Retry support */}
      <div
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-6 end-4 z-50 flex flex-col gap-2 max-w-[calc(100vw-2rem)] sm:max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg backdrop-blur-md transition-all ${
              toast.tone === 'error'
                ? 'border-rose-200 bg-rose-50/95 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/95 dark:text-rose-100'
                : toast.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50/95 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/95 dark:text-emerald-100'
                : 'border-[#E5E7EB] bg-white/95 text-[#111827] dark:border-[#262B38] dark:bg-[#1A1E28]/95 dark:text-[#F3F4F6]'
            }`}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            ) : (
              <Info className="h-4 w-4 shrink-0 opacity-80" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            {toast.onRetry && (
              <button
                type="button"
                onClick={() => {
                  setToasts((prev) => prev.filter((item) => item.id !== toast.id));
                  toast.onRetry?.();
                }}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-black/10 px-2.5 text-xs font-bold hover:bg-black/15 dark:bg-white/15"
              >
                <RefreshCw className="h-3 w-3" />
                <span>إعادة المحاولة</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== toast.id))
              }
              aria-label="إغلاق الإشعار"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProviders');
  }
  return ctx;
}
