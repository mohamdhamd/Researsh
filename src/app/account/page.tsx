import { AccountClient } from '@/components/AccountClient';
import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { getSessionUser } from '@/lib/auth';
import { loadUserWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const user = await getSessionUser();
  const workspace = user
    ? await loadUserWorkspace(user.id)
    : { folders: [], reports: [], dbConfigured: true, dbError: null };

  return (
    <OfflineAuthGate>
      <AccountClient serverUser={user} folders={workspace.folders} />
    </OfflineAuthGate>
  );
}
