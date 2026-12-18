import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import {
  buildOwnedEntityFilter,
  serializeStudySection,
  serializeStudyTopic,
} from '@/lib/serializers';
import { UpdateStudyTopicSchema } from '@/lib/validators';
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
    }).lean();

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
      {
        topic: serializeStudyTopic(topic),
        sections: sections.map((s) => serializeStudySection(s)),
      },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/topics/[id]', err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const parsed = await parseValidatedBody(request, UpdateStudyTopicSchema);
    if (!parsed.ok) return parsed.response;

    const { id } = await context.params;
    const setFields: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) setFields.title = parsed.data.title;
    if (parsed.data.description !== undefined) {
      setFields.description = parsed.data.description;
    }
    if (parsed.data.category !== undefined) {
      setFields.category = parsed.data.category;
    }
    if (parsed.data.accentColor !== undefined) {
      setFields.accentColor = parsed.data.accentColor;
    }
    if (parsed.data.tags !== undefined) {
      setFields.tags = Array.from(
        new Set(parsed.data.tags.map((t) => t.trim()).filter(Boolean))
      );
    }
    if (parsed.data.sourceAi !== undefined) {
      setFields.sourceAi = parsed.data.sourceAi;
    }
    if (parsed.data.isArchived !== undefined) {
      setFields.isArchived = parsed.data.isArchived;
    }
    if (parsed.data.isDeleted !== undefined) {
      setFields.isDeleted = parsed.data.isDeleted;
    }

    const updated = await StudyTopicModel.findOneAndUpdate(
      buildOwnedEntityFilter(id, auth.user.id),
      { $set: setFields },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'الموضوع غير موجود.' }, { status: 404 });
    }

    return NextResponse.json(
      { topic: serializeStudyTopic(updated) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('PATCH /api/topics/[id]', err);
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
    const topic = await StudyTopicModel.findOneAndUpdate(
      buildOwnedEntityFilter(id, auth.user.id),
      { $set: { isDeleted: true } },
      { new: true }
    ).lean();

    if (!topic) {
      return NextResponse.json({ error: 'الموضوع غير موجود.' }, { status: 404 });
    }

    await StudySectionModel.updateMany(
      { userId: auth.userObjectId, topicClientId: topic.clientId },
      { $set: { isDeleted: true }, $inc: { version: 1 } }
    );

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return internalServerError('DELETE /api/topics/[id]', err);
  }
}
