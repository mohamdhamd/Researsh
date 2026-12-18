import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { internalServerError, requireAuthAndDb } from '@/lib/api-helpers';
import { extractPlainTextFromLessonDoc } from '@/lib/courses/extract-formulas';
import {
  buildOwnedEntityFilter,
  formatZodError,
  serializeStudySection,
} from '@/lib/serializers';
import { CreateStudySectionSchema } from '@/lib/validators';
import { StudySectionModel } from '@/models/StudySection';
import { StudyTopicModel } from '@/models/StudyTopic';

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
    const topic = await StudyTopicModel.findOne({
      ...buildOwnedEntityFilter(id, auth.user.id),
      isDeleted: false,
    })
      .select('clientId')
      .lean();

    if (!topic) {
      return NextResponse.json({ error: 'الموضوع غير موجود.' }, { status: 404 });
    }

    const sections = await StudySectionModel.find({
      userId: auth.userObjectId,
      topicClientId: topic.clientId,
      isDeleted: false,
    })
      .sort({ orderIndex: 1, createdAt: 1 })
      .lean();

    return NextResponse.json(
      { sections: sections.map((s) => serializeStudySection(s)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/topics/[id]/sections', err);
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
    const topic = await StudyTopicModel.findOne({
      ...buildOwnedEntityFilter(id, auth.user.id),
      isDeleted: false,
    })
      .select('clientId')
      .lean();

    if (!topic) {
      return NextResponse.json({ error: 'الموضوع غير موجود.' }, { status: 404 });
    }

    const rawBody = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const parsed = CreateStudySectionSchema.safeParse({
      ...rawBody,
      topicClientId: topic.clientId,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const orderIndex =
      parsed.data.orderIndex ??
      (await StudySectionModel.countDocuments({
        userId: auth.userObjectId,
        topicClientId: topic.clientId,
        isDeleted: false,
      }));

    const plainText =
      parsed.data.plainText ||
      (parsed.data.contentJson
        ? extractPlainTextFromLessonDoc(parsed.data.contentJson)
        : '');

    const now = new Date();
    const created = await StudySectionModel.create({
      clientId,
      userId: auth.userObjectId,
      topicClientId: topic.clientId,
      title: parsed.data.title,
      tldr: parsed.data.tldr,
      orderIndex,
      status: parsed.data.status,
      contentJson: parsed.data.contentJson,
      plainText,
      keyTakeaways: parsed.data.keyTakeaways,
      quickCheck: parsed.data.quickCheck,
      notes: parsed.data.notes.map((n) => ({
        ...n,
        createdAt: n.createdAt ? new Date(n.createdAt) : now,
        updatedAt: n.updatedAt ? new Date(n.updatedAt) : now,
      })),
      references: parsed.data.references.map((r) => ({
        ...r,
        createdAt: r.createdAt ? new Date(r.createdAt) : now,
      })),
      version: 1,
      isDeleted: false,
    });

    return NextResponse.json(
      { section: serializeStudySection(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/topics/[id]/sections', err);
  }
}
