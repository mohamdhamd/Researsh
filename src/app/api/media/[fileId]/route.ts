import { NextResponse } from 'next/server';
import { internalServerError, requireAuthAndDb } from '@/lib/api-helpers';
import {
  deleteOwnedGridFSFile,
  findOwnedGridFSFile,
  openOwnedGridFSWebStream,
} from '@/lib/gridfs';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const { fileId } = await context.params;
    const file = await findOwnedGridFSFile(fileId, auth.user.id);
    if (!file) {
      return NextResponse.json(
        { error: 'الملف غير موجود أو غير مصرح بالوصول إليه.' },
        { status: 404 }
      );
    }

    const stream = await openOwnedGridFSWebStream(file._id);
    const { searchParams } = new URL(request.url);
    const asDownload = searchParams.get('download') === '1';

    const contentType =
      file.metadata?.contentType || 'application/octet-stream';
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Length': String(file.length),
      ETag: `"${String(file._id)}-${file.length}"`,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    };

    if (asDownload) {
      headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(file.filename || 'research-file')}`;
    } else {
      headers['Content-Disposition'] = `inline; filename*=UTF-8''${encodeURIComponent(file.filename || 'research-file')}`;
    }

    return new Response(stream, { status: 200, headers });
  } catch (err) {
    return internalServerError('GET /api/media/[fileId]', err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const auth = await requireAuthAndDb();
    if (!auth.ok) {
      return auth.response;
    }

    const { fileId } = await context.params;
    const deleted = await deleteOwnedGridFSFile(fileId, auth.user.id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'الملف غير موجود.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return internalServerError('DELETE /api/media/[fileId]', err);
  }
}
