import { NewReportClient } from '@/components/NewReportClient';
import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { getSessionUser } from '@/lib/auth';
import { loadUserWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function NewReportPage() {
  const user = await getSessionUser();
  const workspace = user
    ? await loadUserWorkspace(user.id)
    : { folders: [], reports: [], dbConfigured: true, dbError: null };

  return (
    <OfflineAuthGate>
      <NewReportClient
        initialFolders={workspace.folders}
        dbError={workspace.dbError}
      />
    </OfflineAuthGate>
  );
}
