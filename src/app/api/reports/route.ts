import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseSinceQuery,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { serializeReport } from '@/lib/serializers';
import { CreateReportSchema } from '@/lib/validators';
import { ReportModel } from '@/models/Report';

export const dynamic = 'force-dynamic';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const { searchParams } = new URL(request.url);
    const sinceResult = parseSinceQuery(searchParams.get('since'));
    if (!sinceResult.ok) {
      return sinceResult.response;
    }

    const filter: Record<string, unknown> = {
      userId: auth.userObjectId,
    };

    if (sinceResult.sinceDate) {
      filter.updatedAt = { $gt: sinceResult.sinceDate };
    } else {
      filter.isDeleted = false;
    }

    const folderId = searchParams.get('folderId')?.trim();
    if (folderId && folderId !== 'all') {
      if (folderId === 'unfiled') {
        filter.$and = [
          ...(Array.isArray(filter.$and) ? filter.$and : []),
          { $or: [{ folderId: null }, { folderId: '' }] },
        ];
      } else {
        filter.folderId = folderId;
      }
    }

    const status = searchParams.get('status')?.trim();
    if (status && status !== 'all') {
      if (!['new', 'studying', 'completed'].includes(status)) {
        return NextResponse.json(
          { error: 'قيمة حالة التقرير غير صالحة.' },
          { status: 400 }
        );
      }
      filter.status = status;
    }

    const search = searchParams.get('search')?.trim();
    if (search) {
      const regex = new RegExp(escapeRegExp(search), 'i');
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        {
          $or: [
            { title: regex },
            { summary: regex },
            { plainText: regex },
            { tags: regex },
          ],
        },
      ];
    }

    const docs = await ReportModel.find(filter)
      .sort({ updatedAt: -1 })
      .lean();

    return NextResponse.json(
      { reports: docs.map((doc) => serializeReport(doc)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/reports', err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const parsed = await parseValidatedBody(request, CreateReportSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const existing = await ReportModel.findOne({
      userId: auth.userObjectId,
      clientId,
    })
      .select('_id')
      .lean();

    if (existing) {
      return NextResponse.json(
        { error: 'يوجد تقرير بنفس المعرف بالفعل.' },
        { status: 409 }
      );
    }

    const uniqueTags = Array.from(
      new Set(parsed.data.tags.map((t) => t.trim()).filter(Boolean))
    );

    const now = new Date();
    const created = await ReportModel.create({
      clientId,
      userId: auth.userObjectId,
      folderId: parsed.data.folderId || null,
      title: parsed.data.title,
      summary:
        parsed.data.summary || parsed.data.structuredSummary?.tldr || '',
      structuredSummary: parsed.data.structuredSummary
        ? {
            ...parsed.data.structuredSummary,
            updatedAt: parsed.data.structuredSummary.updatedAt
              ? new Date(parsed.data.structuredSummary.updatedAt)
              : now,
          }
        : null,
      tags: uniqueTags,
      status: parsed.data.status,
      contentJson: parsed.data.contentJson ?? null,
      plainText: parsed.data.plainText,
      references: parsed.data.references.map((ref) => ({
        ...ref,
        createdAt: ref.createdAt ? new Date(ref.createdAt) : now,
      })),
      notes: parsed.data.notes.map((note) => ({
        ...note,
        createdAt: note.createdAt ? new Date(note.createdAt) : now,
        updatedAt: note.updatedAt ? new Date(note.updatedAt) : now,
      })),
      attachments: parsed.data.attachments.map((att) => ({
        ...att,
        createdAt: att.createdAt ? new Date(att.createdAt) : now,
      })),
      recallCards: parsed.data.recallCards.map((card) => ({
        ...card,
        lastReviewedAt: card.lastReviewedAt ? new Date(card.lastReviewedAt) : null,
      })),
      lastReviewedAt: parsed.data.lastReviewedAt
        ? new Date(parsed.data.lastReviewedAt)
        : null,
      personalDecision: parsed.data.personalDecision,
      relatedReportIds: Array.from(
        new Set(parsed.data.relatedReportIds.map((id) => id.trim()).filter(Boolean))
      ),
      version: 1,
      isDeleted: false,
    });

    return NextResponse.json(
      { report: serializeReport(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/reports', err);
  }
}
