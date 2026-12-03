import { FoldersClient } from '@/components/FoldersClient';
import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { getSessionUser } from '@/lib/auth';
import { loadUserWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function FoldersPage() {
  const user = await getSessionUser();
  const workspace = user
    ? await loadUserWorkspace(user.id)
    : { folders: [], reports: [], dbConfigured: true, dbError: null };

  return (
    <OfflineAuthGate>
      <FoldersClient
        initialFolders={workspace.folders}
        initialReports={workspace.reports}
        dbError={workspace.dbError}
      />
    </OfflineAuthGate>
  );
}
