import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { ReportDetailClient } from '@/components/ReportDetailClient';
import { getSessionUser } from '@/lib/auth';
import { loadSingleReport } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  const { id } = await params;

  const data =
    user && id !== 'offline'
      ? await loadSingleReport(user.id, id)
      : { report: null, folders: [], dbError: null };

  return (
    <OfflineAuthGate>
      <ReportDetailClient
        reportId={id}
        initialReport={data.report}
        initialFolders={data.folders}
        dbError={data.dbError}
      />
    </OfflineAuthGate>
  );
}
