import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { TopicsIndexClient } from '@/components/topics/TopicsIndexClient';
import { getSessionUser } from '@/lib/auth';
import { loadUserStudyTopicsWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function TopicsPage() {
  const user = await getSessionUser();
  const workspace = user
    ? await loadUserStudyTopicsWorkspace(user.id)
    : {
        topics: [],
        sections: [],
        dbError: null,
      };

  return (
    <OfflineAuthGate>
      <TopicsIndexClient
        userId={user?.id ?? ''}
        initialTopics={workspace.topics}
        initialSections={workspace.sections}
        dbError={workspace.dbError}
      />
    </OfflineAuthGate>
  );
}
