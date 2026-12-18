import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { buildOwnedEntityFilter, serializeCourse } from '@/lib/serializers';
import { UpdateCourseSchema } from '@/lib/validators';
import { CourseModel } from '@/models/Course';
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

    const parsed = await parseValidatedBody(request, UpdateCourseSchema);
    if (!parsed.ok) return parsed.response;

    const { id } = await context.params;
    const updates: Record<string, unknown> = {};

    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.description !== undefined) {
      updates.description = parsed.data.description;
    }
    if (parsed.data.category !== undefined) updates.category = parsed.data.category;
    if (parsed.data.level !== undefined) updates.level = parsed.data.level;
    if (parsed.data.accentColor !== undefined) {
      updates.accentColor = parsed.data.accentColor;
    }
    if (parsed.data.tags !== undefined) {
      updates.tags = Array.from(
        new Set(parsed.data.tags.map((t) => t.trim()).filter(Boolean))
      );
    }
    if (parsed.data.youtubeTarget !== undefined) {
      updates.youtubeTarget = parsed.data.youtubeTarget;
    }
    if (parsed.data.isArchived !== undefined) {
      updates.isArchived = parsed.data.isArchived;
    }
    if (parsed.data.isDeleted !== undefined) {
      updates.isDeleted = parsed.data.isDeleted;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'لا توجد بيانات لتحديث الكورس.' },
        { status: 400 }
      );
    }

    const updated = await CourseModel.findOneAndUpdate(
      { ...buildOwnedEntityFilter(id, auth.user.id), isDeleted: false },
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'الكورس غير موجود أو تم حذفه.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { course: serializeCourse(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/courses/[id]', err);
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
    const deleted = await CourseModel.findOneAndUpdate(
      { ...buildOwnedEntityFilter(id, auth.user.id), isDeleted: false },
      { $set: { isDeleted: true } },
      { new: true }
    ).lean();

    if (!deleted) {
      return NextResponse.json(
        { error: 'الكورس غير موجود أو محذوف مسبقًا.' },
        { status: 404 }
      );
    }

    await Promise.all([
      CourseUnitModel.updateMany(
        { userId: auth.userObjectId, courseClientId: deleted.clientId, isDeleted: false },
        { $set: { isDeleted: true } }
      ),
      LessonModel.updateMany(
        { userId: auth.userObjectId, courseClientId: deleted.clientId, isDeleted: false },
        { $set: { isDeleted: true }, $inc: { version: 1 } }
      ),
    ]);

    return NextResponse.json(
      { course: serializeCourse(deleted) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('DELETE /api/courses/[id]', err);
  }
}
