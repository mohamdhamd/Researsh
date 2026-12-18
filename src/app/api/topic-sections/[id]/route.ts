import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { extractPlainTextFromLessonDoc } from '@/lib/courses/extract-formulas';
import {
  buildOwnedEntityFilter,
  serializeStudySection,
} from '@/lib/serializers';
import { UpdateStudySectionSchema } from '@/lib/validators';
import { StudySectionModel } from '@/models/StudySection';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const parsed = await parseValidatedBody(request, UpdateStudySectionSchema);
    if (!parsed.ok) return parsed.response;

    const { id } = await context.params;
    const now = new Date();
    const setFields: Record<string, unknown> = {};

    if (parsed.data.title !== undefined) setFields.title = parsed.data.title;
    if (parsed.data.tldr !== undefined) setFields.tldr = parsed.data.tldr;
    if (parsed.data.orderIndex !== undefined) {
      setFields.orderIndex = parsed.data.orderIndex;
    }
    if (parsed.data.status !== undefined) setFields.status = parsed.data.status;
    if (parsed.data.contentJson !== undefined) {
      setFields.contentJson = parsed.data.contentJson;
      if (parsed.data.plainText === undefined) {
        setFields.plainText = extractPlainTextFromLessonDoc(
          parsed.data.contentJson
        );
      }
    }
    if (parsed.data.plainText !== undefined) {
      setFields.plainText = parsed.data.plainText;
    }
    if (parsed.data.keyTakeaways !== undefined) {
      setFields.keyTakeaways = parsed.data.keyTakeaways;
    }
    if (parsed.data.quickCheck !== undefined) {
      setFields.quickCheck = parsed.data.quickCheck;
    }
    if (parsed.data.notes !== undefined) {
      setFields.notes = parsed.data.notes.map((n) => ({
        ...n,
        createdAt: n.createdAt ? new Date(n.createdAt) : now,
        updatedAt: n.updatedAt ? new Date(n.updatedAt) : now,
      }));
    }
    if (parsed.data.references !== undefined) {
      setFields.references = parsed.data.references.map((r) => ({
        ...r,
        createdAt: r.createdAt ? new Date(r.createdAt) : now,
      }));
    }
    if (parsed.data.isDeleted !== undefined) {
      setFields.isDeleted = parsed.data.isDeleted;
    }

    const updated = await StudySectionModel.findOneAndUpdate(
      buildOwnedEntityFilter(id, auth.user.id),
      { $set: setFields, $inc: { version: 1 } },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'الجزء الفرعي غير موجود.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { section: serializeStudySection(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/topic-sections/[id]', err);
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
    const deleted = await StudySectionModel.findOneAndUpdate(
      buildOwnedEntityFilter(id, auth.user.id),
      { $set: { isDeleted: true }, $inc: { version: 1 } },
      { new: true }
    ).lean();

    if (!deleted) {
      return NextResponse.json(
        { error: 'الجزء الفرعي غير موجود.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return internalServerError('DELETE /api/topic-sections/[id]', err);
  }
}
