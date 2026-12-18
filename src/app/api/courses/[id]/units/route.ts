import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { buildOwnedEntityFilter, serializeCourseUnit } from '@/lib/serializers';
import { CreateCourseUnitSchema } from '@/lib/validators';
import { CourseModel } from '@/models/Course';
import { CourseUnitModel } from '@/models/CourseUnit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const course = await CourseModel.findOne({
      ...buildOwnedEntityFilter(id, auth.user.id),
      isDeleted: false,
    })
      .select('clientId')
      .lean();

    if (!course) {
      return NextResponse.json(
        { error: 'الكورس غير موجود.' },
        { status: 404 }
      );
    }

    const units = await CourseUnitModel.find({
      userId: auth.userObjectId,
      courseClientId: course.clientId,
      isDeleted: false,
    })
      .sort({ orderIndex: 1, createdAt: 1 })
      .lean();

    return NextResponse.json(
      { units: units.map((u) => serializeCourseUnit(u)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/courses/[id]/units', err);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const course = await CourseModel.findOne({
      ...buildOwnedEntityFilter(id, auth.user.id),
      isDeleted: false,
    })
      .select('clientId')
      .lean();

    if (!course) {
      return NextResponse.json(
        { error: 'الكورس غير موجود.' },
        { status: 404 }
      );
    }

    const rawBody = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const bodyWithCourse = {
      ...rawBody,
      courseClientId: course.clientId,
    };

    const parsed = CreateCourseUnitSchema.safeParse(bodyWithCourse);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'بيانات الوحدة غير صالحة.' },
        { status: 400 }
      );
    }

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const currentCount = await CourseUnitModel.countDocuments({
      userId: auth.userObjectId,
      courseClientId: course.clientId,
      isDeleted: false,
    });

    const created = await CourseUnitModel.create({
      clientId,
      userId: auth.userObjectId,
      courseClientId: course.clientId,
      title: parsed.data.title,
      description: parsed.data.description,
      orderIndex: parsed.data.orderIndex ?? currentCount,
      isDeleted: false,
    });

    return NextResponse.json(
      { unit: serializeCourseUnit(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/courses/[id]/units', err);
  }
}
