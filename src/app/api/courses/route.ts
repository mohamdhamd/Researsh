import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { serializeCourse } from '@/lib/serializers';
import { CreateCourseSchema } from '@/lib/validators';
import { CourseModel } from '@/models/Course';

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

    const docs = await CourseModel.find(filter).sort({ updatedAt: -1 }).lean();
    return NextResponse.json(
      { courses: docs.map((d) => serializeCourse(d)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/courses', err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) return auth.response;

    const parsed = await parseValidatedBody(request, CreateCourseSchema);
    if (!parsed.ok) return parsed.response;

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const existing = await CourseModel.findOne({
      userId: auth.userObjectId,
      clientId,
    }).lean();

    if (existing) {
      return NextResponse.json(
        { error: 'يوجد كورس بنفس المعرف بالفعل.' },
        { status: 409 }
      );
    }

    const created = await CourseModel.create({
      clientId,
      userId: auth.userObjectId,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      level: parsed.data.level,
      accentColor: parsed.data.accentColor,
      tags: Array.from(
        new Set(parsed.data.tags.map((t) => t.trim()).filter(Boolean))
      ),
      youtubeTarget: parsed.data.youtubeTarget,
      isDeleted: false,
    });

    return NextResponse.json(
      { course: serializeCourse(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/courses', err);
  }
}
