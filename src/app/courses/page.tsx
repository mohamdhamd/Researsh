import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { CoursesIndexClient } from '@/components/courses/CoursesIndexClient';
import { getSessionUser } from '@/lib/auth';
import { loadUserCoursesWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function CoursesPage() {
  const user = await getSessionUser();
  const workspace = user
    ? await loadUserCoursesWorkspace(user.id)
    : {
        courses: [],
        units: [],
        lessons: [],
        dbError: null,
      };

  return (
    <OfflineAuthGate>
      <CoursesIndexClient
        userId={user?.id ?? ''}
        initialCourses={workspace.courses}
        initialUnits={workspace.units}
        initialLessons={workspace.lessons}
        dbError={workspace.dbError}
      />
    </OfflineAuthGate>
  );
}
