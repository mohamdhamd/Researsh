import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  internalServerError,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import {
  extractFormulasFromTipTapDoc,
  extractPlainTextFromLessonDoc,
} from '@/lib/courses/extract-formulas';
import { buildOwnedEntityFilter, serializeLesson } from '@/lib/serializers';
import { CreateLessonSchema } from '@/lib/validators';
import { CourseModel } from '@/models/Course';
import { LessonModel } from '@/models/Lesson';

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

    const lessons = await LessonModel.find({
      userId: auth.userObjectId,
      courseClientId: course.clientId,
      isDeleted: false,
    })
      .sort({ orderIndex: 1, createdAt: 1 })
      .lean();

    return NextResponse.json(
      { lessons: lessons.map((l) => serializeLesson(l)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/courses/[id]/lessons', err);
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
    const parsed = CreateLessonSchema.safeParse({
      ...rawBody,
      courseClientId: course.clientId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'بيانات الدرس غير صالحة.' },
        { status: 400 }
      );
    }

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const siblingCount = await LessonModel.countDocuments({
      userId: auth.userObjectId,
      unitClientId: parsed.data.unitClientId,
      isDeleted: false,
    });

    const now = new Date();
    const extractedFormulas =
      parsed.data.extractedFormulas ??
      (parsed.data.contentJson
        ? extractFormulasFromTipTapDoc(parsed.data.contentJson)
        : []);
    const plainText =
      parsed.data.plainText ||
      (parsed.data.contentJson
        ? extractPlainTextFromLessonDoc(parsed.data.contentJson)
        : '');

    const created = await LessonModel.create({
      clientId,
      userId: auth.userObjectId,
      courseClientId: course.clientId,
      unitClientId: parsed.data.unitClientId,
      title: parsed.data.title,
      summary: parsed.data.summary,
      orderIndex: parsed.data.orderIndex ?? siblingCount,
      studyStatus: parsed.data.studyStatus,
      contentJson: parsed.data.contentJson ?? null,
      plainText,
      extractedFormulas,
      quiz: parsed.data.quiz,
      teachingPrep: parsed.data.teachingPrep,
      references: parsed.data.references.map((ref) => ({
        ...ref,
        createdAt: ref.createdAt ? new Date(ref.createdAt) : now,
      })),
      notes: parsed.data.notes.map((note) => ({
        ...note,
        createdAt: note.createdAt ? new Date(note.createdAt) : now,
        updatedAt: note.updatedAt ? new Date(note.updatedAt) : now,
      })),
      linkedReportClientIds: parsed.data.linkedReportClientIds,
      version: 1,
      isDeleted: false,
    });

    return NextResponse.json(
      { lesson: serializeLesson(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/courses/[id]/lessons', err);
  }
}
