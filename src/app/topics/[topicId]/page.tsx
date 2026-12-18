import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { TopicWorkspaceClient } from '@/components/topics/TopicWorkspaceClient';
import { getSessionUser } from '@/lib/auth';
import { loadSingleStudyTopicData } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function TopicDetailPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const { topicId } = await params;
  const user = await getSessionUser();

  const data =
    user && topicId !== 'offline'
      ? await loadSingleStudyTopicData(user.id, topicId)
      : {
          topic: null,
          sections: [],
          dbError: null,
        };

  return (
    <OfflineAuthGate>
      <TopicWorkspaceClient
        userId={user?.id ?? ''}
        topicId={topicId}
        initialTopic={data.topic}
        initialSections={data.sections}
        dbError={data.dbError}
      />
    </OfflineAuthGate>
  );
}
