import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseSinceQuery,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { serializeFolder } from '@/lib/serializers';
import { CreateFolderSchema } from '@/lib/validators';
import { FolderModel } from '@/models/Folder';

export const dynamic = 'force-dynamic';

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
      // Incremental sync returns both updates and soft-delete tombstones since timestamp.
      filter.updatedAt = { $gt: sinceResult.sinceDate };
    } else {
      filter.isDeleted = false;
    }

    const docs = await FolderModel.find(filter)
      .sort({ createdAt: 1 })
      .lean();

    return NextResponse.json(
      { folders: docs.map((doc) => serializeFolder(doc)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/folders', err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const parsed = await parseValidatedBody(request, CreateFolderSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const existing = await FolderModel.findOne({
      userId: auth.userObjectId,
      clientId,
    })
      .select('_id')
      .lean();

    if (existing) {
      return NextResponse.json(
        { error: 'يوجد مجلد بنفس المعرف بالفعل.' },
        { status: 409 }
      );
    }

    const created = await FolderModel.create({
      clientId,
      userId: auth.userObjectId,
      name: parsed.data.name,
      color: parsed.data.color,
      isDeleted: false,
    });

    return NextResponse.json(
      { folder: serializeFolder(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/folders', err);
  }
}
