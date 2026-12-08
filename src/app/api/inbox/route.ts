import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  internalServerError,
  parseValidatedBody,
  requireAuthAndDb,
} from '@/lib/api-helpers';
import { serializeInboxItem } from '@/lib/serializers';
import { CreateInboxItemSchema } from '@/lib/validators';
import { InboxItemModel } from '@/models/InboxItem';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get('status')?.trim();

    const filter: Record<string, unknown> = {
      userId: auth.userObjectId,
      isDeleted: false,
    };
    if (
      statusParam === 'open' ||
      statusParam === 'converted' ||
      statusParam === 'archived'
    ) {
      filter.status = statusParam;
    }

    const docs = await InboxItemModel.find(filter).sort({ updatedAt: -1 }).lean();

    return NextResponse.json(
      { items: docs.map((doc) => serializeInboxItem(doc)) },
      { status: 200 }
    );
  } catch (err) {
    return internalServerError('GET /api/inbox', err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const parsed = await parseValidatedBody(request, CreateInboxItemSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const clientId = parsed.data.clientId ?? crypto.randomUUID();
    const existing = await InboxItemModel.findOne({
      userId: auth.userObjectId,
      clientId,
    }).lean();

    if (existing) {
      return NextResponse.json(
        { error: 'عنصر الالتقاط موجود بالفعل.' },
        { status: 409 }
      );
    }

    const created = await InboxItemModel.create({
      clientId,
      userId: auth.userObjectId,
      kind: parsed.data.kind,
      content: parsed.data.content,
      url: parsed.data.url,
      attachmentId: parsed.data.attachmentId ?? null,
      inlineThumbnail: parsed.data.inlineThumbnail ?? '',
      status: parsed.data.status,
      convertedReportClientId: parsed.data.convertedReportClientId ?? null,
      isDeleted: false,
    });

    return NextResponse.json(
      { item: serializeInboxItem(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    return internalServerError('POST /api/inbox', err);
  }
}
