import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { buildOwnedEntityFilter, serializeReport } from '@/lib/serializers';
import { UpdateReportSchema } from '@/lib/validators';
import { ReportModel } from '@/models/Report';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const { id } = await context.params;
    const doc = await ReportModel.findOne({
      ...buildOwnedEntityFilter(id, auth.user.id),
      isDeleted: false,
    }).lean();

    if (!doc) {
      return NextResponse.json(
        { error: 'التقرير غير موجود أو تم حذفه.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { report: serializeReport(doc) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/reports/[id]', err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const parsed = await parseValidatedBody(request, UpdateReportSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { id } = await context.params;
    const updates: Record<string, unknown> = {};

    if (parsed.data.folderId !== undefined) {
      updates.folderId = parsed.data.folderId || null;
    }
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.summary !== undefined) updates.summary = parsed.data.summary;
    if (parsed.data.structuredSummary !== undefined) {
      if (parsed.data.structuredSummary === null) {
        updates.structuredSummary = null;
      } else {
        updates.structuredSummary = {
          ...parsed.data.structuredSummary,
          updatedAt: parsed.data.structuredSummary.updatedAt
            ? new Date(parsed.data.structuredSummary.updatedAt)
            : new Date(),
        };
        if (parsed.data.summary === undefined) {
          updates.summary = parsed.data.structuredSummary.tldr;
        }
      }
    }
    if (parsed.data.tags !== undefined) {
      updates.tags = Array.from(
        new Set(parsed.data.tags.map((t) => t.trim()).filter(Boolean))
      );
    }
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
      if (parsed.data.isArchived === undefined) {
        updates.isArchived = parsed.data.status === 'completed';
      }
    }
    if (parsed.data.isArchived !== undefined) {
      updates.isArchived = parsed.data.isArchived;
    }
    if (parsed.data.contentJson !== undefined) {
      updates.contentJson = parsed.data.contentJson;
    }
    if (parsed.data.plainText !== undefined) {
      updates.plainText = parsed.data.plainText;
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
    if (parsed.data.attachments !== undefined) {
      const now = new Date();
      updates.attachments = parsed.data.attachments.map((att) => ({
        ...att,
        createdAt: att.createdAt ? new Date(att.createdAt) : now,
      }));
    }
    if (parsed.data.recallCards !== undefined) {
      updates.recallCards = parsed.data.recallCards.map((card) => ({
        ...card,
        lastReviewedAt: card.lastReviewedAt ? new Date(card.lastReviewedAt) : null,
      }));
    }
    if (parsed.data.lastReviewedAt !== undefined) {
      updates.lastReviewedAt = parsed.data.lastReviewedAt
        ? new Date(parsed.data.lastReviewedAt)
        : null;
    }
    if (parsed.data.personalDecision !== undefined) {
      updates.personalDecision = parsed.data.personalDecision;
    }
    if (parsed.data.relatedReportIds !== undefined) {
      updates.relatedReportIds = Array.from(
        new Set(parsed.data.relatedReportIds.map((rid) => rid.trim()).filter(Boolean))
      );
    }
    if (parsed.data.isDeleted !== undefined) {
      updates.isDeleted = parsed.data.isDeleted;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'لا توجد بيانات لتحديث التقرير.' },
        { status: 400 }
      );
    }

    const updated = await ReportModel.findOneAndUpdate(
      {
        ...buildOwnedEntityFilter(id, auth.user.id),
        isDeleted: false,
      },
      {
        $set: updates,
        $inc: { version: 1 },
      },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'التقرير غير موجود أو تم حذفه.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { report: serializeReport(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/reports/[id]', err);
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
    const updated = await ReportModel.findOneAndUpdate(
      {
        ...buildOwnedEntityFilter(id, auth.user.id),
        isDeleted: false,
      },
      {
        $set: { isDeleted: true },
        $inc: { version: 1 },
      },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'التقرير غير موجود أو محذوف مسبقًا.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { report: serializeReport(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('DELETE /api/reports/[id]', err);
  }
}
