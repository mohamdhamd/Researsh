import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { buildOwnedEntityFilter, serializeCourseUnit } from '@/lib/serializers';
import { UpdateCourseUnitSchema } from '@/lib/validators';
import { CourseUnitModel } from '@/models/CourseUnit';
import { LessonModel } from '@/models/Lesson';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const parsed = await parseValidatedBody(request, UpdateCourseUnitSchema);
    if (!parsed.ok) return parsed.response;

    const { id } = await context.params;
    const updates: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.description !== undefined) {
      updates.description = parsed.data.description;
    }
    if (parsed.data.orderIndex !== undefined) {
      updates.orderIndex = parsed.data.orderIndex;
    }
    if (parsed.data.isDeleted !== undefined) {
      updates.isDeleted = parsed.data.isDeleted;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'لا توجد بيانات لتحديث الوحدة.' },
        { status: 400 }
      );
    }

    const updated = await CourseUnitModel.findOneAndUpdate(
      { ...buildOwnedEntityFilter(id, auth.user.id), isDeleted: false },
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'الوحدة غير موجودة أو تم حذفها.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { unit: serializeCourseUnit(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/course-units/[id]', err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const deleted = await CourseUnitModel.findOneAndUpdate(
      { ...buildOwnedEntityFilter(id, auth.user.id), isDeleted: false },
      { $set: { isDeleted: true } },
      { new: true }
    ).lean();

    if (!deleted) {
      return NextResponse.json(
        { error: 'الوحدة غير موجودة أو محذوفة مسبقًا.' },
        { status: 404 }
      );
    }

    await LessonModel.updateMany(
      {
        userId: auth.userObjectId,
        unitClientId: deleted.clientId,
        isDeleted: false,
      },
      { $set: { isDeleted: true }, $inc: { version: 1 } }
    );

    return NextResponse.json(
      { unit: serializeCourseUnit(deleted) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('DELETE /api/course-units/[id]', err);
  }
}
