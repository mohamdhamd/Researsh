import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { buildOwnedEntityFilter, serializeFolder } from '@/lib/serializers';
import { UpdateFolderSchema } from '@/lib/validators';
import { FolderModel } from '@/models/Folder';
import { ReportModel } from '@/models/Report';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const parsed = await parseValidatedBody(request, UpdateFolderSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { id } = await context.params;
    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.color !== undefined) updates.color = parsed.data.color;
    if (parsed.data.isDeleted !== undefined) {
      updates.isDeleted = parsed.data.isDeleted;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'لا توجد حقول لتحديثها.' },
        { status: 400 }
      );
    }

    const updated = await FolderModel.findOneAndUpdate(
      {
        ...buildOwnedEntityFilter(id, auth.user.id),
        isDeleted: false,
      },
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'المجلد غير موجود أو تم حذفه.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { folder: serializeFolder(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/folders/[id]', err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const { id } = await context.params;
    const updated = await FolderModel.findOneAndUpdate(
      {
        ...buildOwnedEntityFilter(id, auth.user.id),
        isDeleted: false,
      },
      { $set: { isDeleted: true } },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'المجلد غير موجود أو محذوف مسبقًا.' },
        { status: 404 }
      );
    }

    // Preserve all child reports as unfiled rather than abandoning them inside a deleted folder.
    await ReportModel.updateMany(
      {
        userId: auth.userObjectId,
        folderId: { $in: [String(updated._id), updated.clientId] },
        isDeleted: false,
      },
      { $set: { folderId: null }, $inc: { version: 1 } }
    );

    return NextResponse.json(
      { folder: serializeFolder(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('DELETE /api/folders/[id]', err);
  }
}
