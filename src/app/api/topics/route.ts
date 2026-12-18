import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { serializeStudyTopic } from '@/lib/serializers';
import { CreateStudyTopicSchema } from '@/lib/validators';
import { StudyTopicModel } from '@/models/StudyTopic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category')?.trim();
    const filter: Record<string, unknown> = {
      userId: auth.userObjectId,
      isDeleted: false,
    };
    if (category && category !== 'all') {
      filter.category = category;
    }

    const docs = await StudyTopicModel.find(filter)
      .sort({ updatedAt: -1 })
      .lean();

    return NextResponse.json(
      { topics: docs.map((d) => serializeStudyTopic(d)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/topics', err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const parsed = await parseValidatedBody(request, CreateStudyTopicSchema);
    if (!parsed.ok) return parsed.response;

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const existing = await StudyTopicModel.findOne({
      userId: auth.userObjectId,
      clientId,
    }).lean();

    if (existing) {
      return NextResponse.json(
        { error: 'يوجد موضوع بنفس المعرف بالفعل.' },
        { status: 409 }
      );
    }

    const created = await StudyTopicModel.create({
      clientId,
      userId: auth.userObjectId,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      accentColor: parsed.data.accentColor,
      tags: Array.from(
        new Set(parsed.data.tags.map((t) => t.trim()).filter(Boolean))
      ),
      sourceAi: parsed.data.sourceAi,
      isDeleted: false,
    });

    return NextResponse.json(
      { topic: serializeStudyTopic(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/topics', err);
  }
}
