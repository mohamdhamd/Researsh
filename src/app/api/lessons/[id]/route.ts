import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import {
  extractFormulasFromTipTapDoc,
  extractPlainTextFromLessonDoc,
} from '@/lib/courses/extract-formulas';
import { buildOwnedEntityFilter, serializeLesson } from '@/lib/serializers';
import { UpdateLessonSchema } from '@/lib/validators';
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
    const lesson = await LessonModel.findOne({
      ...buildOwnedEntityFilter(id, auth.user.id),
      isDeleted: false,
    }).lean();

    if (!lesson) {
      return NextResponse.json(
        { error: 'الدرس غير موجود أو تم حذفه.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ lesson: serializeLesson(lesson) }, { status: 200 });
  } catch (err) {
    return internalServerError('GET /api/lessons/[id]', err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const parsed = await parseValidatedBody(request, UpdateLessonSchema);
    if (!parsed.ok) return parsed.response;

    const { id } = await context.params;
    const updates: Record<string, unknown> = {};

    if (parsed.data.unitClientId !== undefined) {
      updates.unitClientId = parsed.data.unitClientId;
    }
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.summary !== undefined) updates.summary = parsed.data.summary;
    if (parsed.data.orderIndex !== undefined) {
      updates.orderIndex = parsed.data.orderIndex;
    }
    if (parsed.data.studyStatus !== undefined) {
      updates.studyStatus = parsed.data.studyStatus;
    }
    if (parsed.data.contentJson !== undefined) {
      updates.contentJson = parsed.data.contentJson;
      if (parsed.data.extractedFormulas === undefined) {
        updates.extractedFormulas = extractFormulasFromTipTapDoc(
          parsed.data.contentJson
        );
      }
      if (parsed.data.plainText === undefined) {
        updates.plainText = extractPlainTextFromLessonDoc(parsed.data.contentJson);
      }
    }
    if (parsed.data.plainText !== undefined) {
      updates.plainText = parsed.data.plainText;
    }
    if (parsed.data.extractedFormulas !== undefined) {
      updates.extractedFormulas = parsed.data.extractedFormulas;
    }
    if (parsed.data.quiz !== undefined) updates.quiz = parsed.data.quiz;
    if (parsed.data.teachingPrep !== undefined) {
      updates.teachingPrep = parsed.data.teachingPrep;
    }
    if (parsed.data.references !== undefined) {
      const now = new Date();
      updates.references = parsed.data.references.map((ref) => ({
        ...ref,
        createdAt: ref.createdAt ? new Date(ref.createdAt) : now,
      }));
    }
    if (parsed.data.notes !== undefined) {
      const now = new Date();
      updates.notes = parsed.data.notes.map((note) => ({
        ...note,
        createdAt: note.createdAt ? new Date(note.createdAt) : now,
        updatedAt: note.updatedAt ? new Date(note.updatedAt) : now,
      }));
    }
    if (parsed.data.linkedReportClientIds !== undefined) {
      updates.linkedReportClientIds = Array.from(
        new Set(
          parsed.data.linkedReportClientIds.map((rid) => rid.trim()).filter(Boolean)
        )
      );
    }
    if (parsed.data.isDeleted !== undefined) {
      updates.isDeleted = parsed.data.isDeleted;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'لا توجد بيانات لتحديث الدرس.' },
        { status: 400 }
      );
    }

    const updated = await LessonModel.findOneAndUpdate(
      { ...buildOwnedEntityFilter(id, auth.user.id), isDeleted: false },
      { $set: updates, $inc: { version: 1 } },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'الدرس غير موجود أو تم حذفه.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { lesson: serializeLesson(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/lessons/[id]', err);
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
    const deleted = await LessonModel.findOneAndUpdate(
      { ...buildOwnedEntityFilter(id, auth.user.id), isDeleted: false },
      { $set: { isDeleted: true }, $inc: { version: 1 } },
      { new: true }
    ).lean();

    if (!deleted) {
      return NextResponse.json(
        { error: 'الدرس غير موجود أو محذوف مسبقًا.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { lesson: serializeLesson(deleted) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('DELETE /api/lessons/[id]', err);
  }
}
