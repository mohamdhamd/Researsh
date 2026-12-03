'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Edit3,
  FolderOpen,
  FolderPlus,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import {
  createFolderLocalFirst,
  hydrateWorkspaceIntoDexie,
  softDeleteFolderLocalFirst,
  updateFolderLocalFirst,
  useLiveUserFolders,
  useLiveUserReports,
} from '@/lib/offline/repository';
import { FOLDER_COLORS } from '@/lib/report-constants';
import type { FolderItem, ReportItem } from '@/types';

export function FoldersClient({
  initialFolders,
  initialReports,
  dbError,
}: {
  initialFolders: FolderItem[];
  initialReports: ReportItem[];
  dbError: string | null;
}) {
  const { user, isOnline, showToast } = useAppContext();

  useEffect(() => {
    if (user?.id && (initialFolders.length > 0 || initialReports.length > 0)) {
      void hydrateWorkspaceIntoDexie(user.id, initialFolders, initialReports);
    }
  }, [user?.id, initialFolders, initialReports]);

  const { folders } = useLiveUserFolders(user?.id, initialFolders);
  const { reports } = useLiveUserReports(user?.id, initialReports);

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(FOLDER_COLORS[0].hex);
  const [creating, setCreating] = useState(false);

  const [editing, setEditing] = useState<FolderItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string>(FOLDER_COLORS[0].hex);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<FolderItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const countsByFolder = useMemo(() => {
    const map = new Map<string, number>();
    for (const rep of reports) {
      if (!rep.folderId) continue;
      map.set(rep.folderId, (map.get(rep.folderId) ?? 0) + 1);
    }
    return map;
  }, [reports]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.id || !newName.trim() || creating) return;
    setCreating(true);
    try {
      await createFolderLocalFirst({
        userId: user.id,
        name: newName.trim(),
        color: newColor,
      });
      setNewName('');
      showToast(
        isOnline
          ? 'تم إنشاء المجلد محليًا وجارٍ المزامنة.'
          : 'تم إنشاء المجلد محليًا — سيُرفع عند عودة الاتصال.',
        'success'
      );
    } finally {
      setCreating(false);
    }
  }

  function openEditModal(folder: FolderItem) {
    setEditing(folder);
    setEditName(folder.name);
    setEditColor(folder.color || FOLDER_COLORS[0].hex);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.id || !editing || !editName.trim() || savingEdit) return;
    setSavingEdit(true);
    try {
      await updateFolderLocalFirst({
        userId: user.id,
        clientId: editing.clientId,
        name: editName.trim(),
        color: editColor,
      });
      setEditing(null);
      showToast('تم تحديث المجلد محليًا.', 'success');
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDeleteFolder() {
    if (!user?.id || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await softDeleteFolderLocalFirst({
        userId: user.id,
        clientId: deleteTarget.clientId,
      });
      setDeleteTarget(null);
      showToast('تم حذف المجلد مع بقاء التقارير في قسم غير مصنف.', 'success');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#111827] dark:text-[#F3F4F6]">
          إدارة المجلدات البحثية
        </h1>
        <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          أنشئ مجلدات بمجالات أبحاثك وخصّص ألوانها — متاح فورًا حتى دون إنترنت.
        </p>
      </div>

      {dbError && isOnline && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100"
        >
          {dbError}
        </div>
      )}

      {/* Create Folder Card */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5 space-y-4 dark:border-[#262B38] dark:bg-[#12151C]"
      >
        <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
          إضافة مجلد جديد
        </h2>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="folder-name-input" className="block text-sm font-medium">
              اسم المجلد
            </label>
            <input
              id="folder-name-input"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: الطاقة المتجددة، الذكاء الاصطناعي..."
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FolderPlus className="h-4 w-4" />
            )}
            <span>إنشاء المجلد</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            لون المجلد:
          </span>
          {FOLDER_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setNewColor(c.hex)}
              aria-label={c.label}
              title={c.label}
              className={`h-11 w-11 rounded-full border-2 transition-transform ${
                newColor === c.hex
                  ? 'scale-105 border-[#111827] dark:border-white'
                  : 'border-transparent opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>
      </form>

      {/* Folders List */}
      {folders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
          <FolderOpen className="mx-auto mb-2.5 h-8 w-8 text-[#0F766E] dark:text-[#14B8A6]" />
          <p className="font-semibold">لا توجد مجلدات حتى الآن</p>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            أضف أول مجلد من النموذج أعلاه لبدء تصنيف تقاريرك.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {folders.map((folder) => {
            const count =
              (countsByFolder.get(folder.clientId) ?? 0) +
              (folder._id !== folder.clientId
                ? countsByFolder.get(folder._id) ?? 0
                : 0);

            return (
              <div
                key={folder.clientId}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]"
              >
                <Link
                  href={`/?folderId=${encodeURIComponent(folder.clientId)}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: folder.color || '#0F766E' }}
                  >
                    <FolderOpen className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#111827] dark:text-[#F3F4F6]">
                      {folder.name}
                    </p>
                    <p className="text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                      {count} تقرير
                    </p>
                  </div>
                </Link>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(folder)}
                    aria-label={`تعديل ${folder.name}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(folder)}
                    aria-label={`حذف ${folder.name}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-rose-700 hover:bg-rose-50 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Folder Modal */}
      <BottomSheet
        open={Boolean(editing)}
        onClose={() => !savingEdit && setEditing(null)}
        title="تعديل بيانات المجلد"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-folder-name" className="block text-sm font-medium">
              اسم المجلد
            </label>
            <input
              id="edit-folder-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => setEditColor(c.hex)}
                aria-label={c.label}
                className={`h-11 w-11 rounded-full border-2 ${
                  editColor === c.hex
                    ? 'border-[#111827] dark:border-white scale-105'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={savingEdit || !editName.trim()}
              className="min-h-11 flex-1 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {savingEdit ? 'جاري الحفظ...' : 'حفظ التعديلات'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Delete Folder Modal */}
      <BottomSheet
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="تأكيد حذف المجلد"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#D1D5DB]">
            سيتم حذف المجلد{' '}
            <strong className="text-[#111827] dark:text-[#F3F4F6]">
              «{deleteTarget?.name}»
            </strong>
            ، بينما ستبقى جميع التقارير الموجودة بداخله محفوظة ضمن قسم «غير
            مصنف».
          </p>
          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={confirmDeleteFolder}
              className="min-h-11 flex-1 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'جاري الحذف...' : 'حذف المجلد'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
