import mongoose from 'mongoose';
import { connectToDatabase, isDatabaseConfigured } from '@/lib/mongodb';
import {
  serializeFolder,
  serializeInboxItem,
  serializeReport,
} from '@/lib/serializers';
import { FolderModel } from '@/models/Folder';
import { InboxItemModel } from '@/models/InboxItem';
import { ReportModel } from '@/models/Report';
import type { FolderItem, InboxItem, ReportItem } from '@/types';

export interface WorkspaceSnapshot {
  folders: FolderItem[];
  reports: ReportItem[];
  inboxItems: InboxItem[];
  dbConfigured: boolean;
  dbError: string | null;
}

/**
 * Loads non-deleted folders, reports, and inbox items scoped to the authenticated user.
 */
export async function loadUserWorkspace(
  userId: string
): Promise<WorkspaceSnapshot> {
  if (!isDatabaseConfigured()) {
    return {
      folders: [],
      reports: [],
      inboxItems: [],
      dbConfigured: false,
      dbError: 'متغير البيئة MONGODB_URI غير مضبوط بعد.',
    };
  }

  if (!mongoose.isValidObjectId(userId)) {
    return {
      folders: [],
      reports: [],
      inboxItems: [],
      dbConfigured: true,
      dbError: 'معرف الحساب غير صالح.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const [folderDocs, reportDocs, inboxDocs] = await Promise.all([
      FolderModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ createdAt: 1 })
        .lean(),
      ReportModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ updatedAt: -1 })
        .lean(),
      InboxItemModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    return {
      folders: folderDocs.map((doc) => serializeFolder(doc)),
      reports: reportDocs.map((doc) => serializeReport(doc)),
      inboxItems: inboxDocs.map((doc) => serializeInboxItem(doc)),
      dbConfigured: true,
      dbError: null,
    };
  } catch (err) {
    console.error('[loadUserWorkspace]', err);
    return {
      folders: [],
      reports: [],
      inboxItems: [],
      dbConfigured: true,
      dbError: 'تعذر الاتصال بقاعدة البيانات حاليًا. حاول التحديث لاحقًا.',
    };
  }
}

/**
 * Loads a single non-deleted report owned by the authenticated user.
 */
export async function loadSingleReport(
  userId: string,
  reportId: string
): Promise<{
  report: ReportItem | null;
  folders: FolderItem[];
  dbError: string | null;
}> {
  if (!isDatabaseConfigured() || !mongoose.isValidObjectId(userId)) {
    return {
      report: null,
      folders: [],
      dbError: 'قاعدة البيانات غير متاحة حاليًا.',
    };
  }

  try {
    await connectToDatabase();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const idFilter = mongoose.isValidObjectId(reportId)
      ? { $or: [{ _id: new mongoose.Types.ObjectId(reportId) }, { clientId: reportId }] }
      : { clientId: reportId };

    const [reportDoc, folderDocs] = await Promise.all([
      ReportModel.findOne({
        userId: userObjectId,
        isDeleted: false,
        ...idFilter,
      }).lean(),
      FolderModel.find({ userId: userObjectId, isDeleted: false })
        .sort({ createdAt: 1 })
        .lean(),
    ]);

    return {
      report: reportDoc ? serializeReport(reportDoc) : null,
      folders: folderDocs.map((doc) => serializeFolder(doc)),
      dbError: null,
    };
  } catch (err) {
    console.error('[loadSingleReport]', err);
    return {
      report: null,
      folders: [],
      dbError: 'تعذر تحميل التقرير من الخادم حاليًا.',
    };
  }
}
