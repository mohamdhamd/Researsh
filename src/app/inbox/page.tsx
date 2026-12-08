import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { InboxClient } from '@/components/inbox/InboxClient';
import { getSessionUser } from '@/lib/auth';
import { loadUserWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  const user = await getSessionUser();
  const workspace = user
    ? await loadUserWorkspace(user.id)
    : {
        folders: [],
        reports: [],
        inboxItems: [],
        dbConfigured: true,
        dbError: null,
      };

  return (
    <OfflineAuthGate>
      <InboxClient
        userId={user?.id ?? ''}
        initialItems={workspace.inboxItems}
        initialFolders={workspace.folders}
        initialReports={workspace.reports}
      />
    </OfflineAuthGate>
  );
}
