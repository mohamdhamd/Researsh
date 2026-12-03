import { NextResponse } from 'next/server';
import { connectToDatabase, isDatabaseConfigured } from '@/lib/mongodb';
import { FolderModel } from '@/models/Folder';
import { ReportModel } from '@/models/Report';
import { UserModel } from '@/models/User';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const databaseConfigured = isDatabaseConfigured();
  const jwtSecret = process.env.JWT_SECRET?.trim() ?? '';
  const jwtConfigured = jwtSecret.length > 0;
  const jwtStrong = jwtSecret.length >= 32;

  if (!databaseConfigured) {
    return NextResponse.json(
      {
        ok: false,
        databaseConfigured: false,
        databaseConnected: false,
        jwtConfigured,
        jwtStrong,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }

  try {
    await connectToDatabase();
    const [users, folders, reports] = await Promise.all([
      UserModel.countDocuments(),
      FolderModel.countDocuments({ isDeleted: false }),
      ReportModel.countDocuments({ isDeleted: false }),
    ]);

    return NextResponse.json(
      {
        ok: jwtConfigured,
        databaseConfigured: true,
        databaseConnected: true,
        jwtConfigured,
        jwtStrong,
        counts: { users, folders, reports },
        timestamp: new Date().toISOString(),
      },
      { status: jwtConfigured ? 200 : 503 }
    );
  } catch (err) {
    console.error('[GET /api/health]', err);
    return NextResponse.json(
      {
        ok: false,
        databaseConfigured: true,
        databaseConnected: false,
        jwtConfigured,
        jwtStrong,
        error: 'تعذر الاتصال بقاعدة البيانات.',
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
