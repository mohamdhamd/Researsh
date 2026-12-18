import { DashboardClient } from '@/components/DashboardClient';
import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { getSessionUser } from '@/lib/auth';
import { loadUserWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    folderId?: string;
    status?: string;
    search?: string;
    view?: string;
  }>;
}) {
  const user = await getSessionUser();
  const params = await searchParams;
  const workspace = user
    ? await loadUserWorkspace(user.id)
    : {
        folders: [],
        reports: [],
        inboxItems: [],
        dbConfigured: true,
        dbError: null,
      };

  const initialView =
    params.view === 'archive' || params.status === 'completed'
      ? 'archive'
      : 'active';

  return (
    <OfflineAuthGate>
      <DashboardClient
        initialFolders={workspace.folders}
        initialReports={workspace.reports}
        initialInboxItems={workspace.inboxItems}
        dbError={workspace.dbError}
        initialFolderId={params.folderId ?? 'all'}
        initialStatus={params.status ?? 'all'}
        initialSearch={params.search ?? ''}
        initialView={initialView}
      />
    </OfflineAuthGate>
  );
}
