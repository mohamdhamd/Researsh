import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { buildOwnedEntityFilter, serializeInboxItem } from '@/lib/serializers';
import { UpdateInboxItemSchema } from '@/lib/validators';
import { InboxItemModel } from '@/models/InboxItem';

export const runtime = 'nodejs';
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

    const parsed = await parseValidatedBody(request, UpdateInboxItemSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { id } = await context.params;
    const updates: Record<string, unknown> = {};

    if (parsed.data.kind !== undefined) updates.kind = parsed.data.kind;
    if (parsed.data.content !== undefined) updates.content = parsed.data.content;
    if (parsed.data.url !== undefined) updates.url = parsed.data.url;
    if (parsed.data.attachmentId !== undefined) {
      updates.attachmentId = parsed.data.attachmentId;
    }
    if (parsed.data.inlineThumbnail !== undefined) {
      updates.inlineThumbnail = parsed.data.inlineThumbnail;
    }
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.convertedReportClientId !== undefined) {
      updates.convertedReportClientId = parsed.data.convertedReportClientId;
    }
    if (parsed.data.isDeleted !== undefined) {
      updates.isDeleted = parsed.data.isDeleted;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'لا توجد بيانات لتحديث العنصر.' },
        { status: 400 }
      );
    }

    const updated = await InboxItemModel.findOneAndUpdate(
      {
        ...buildOwnedEntityFilter(id, auth.user.id),
        isDeleted: false,
      },
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'عنصر الوارد غير موجود أو تم حذفه.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { item: serializeInboxItem(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/inbox/[id]', err);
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
    const updated = await InboxItemModel.findOneAndUpdate(
      {
        ...buildOwnedEntityFilter(id, auth.user.id),
        isDeleted: false,
      },
      { $set: { isDeleted: true } },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'عنصر الوارد غير موجود أو محذوف مسبقًا.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { item: serializeInboxItem(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('DELETE /api/inbox/[id]', err);
  }
}
