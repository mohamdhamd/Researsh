import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { LessonWorkspaceClient } from '@/components/courses/LessonWorkspaceClient';
import { getSessionUser } from '@/lib/auth';
import { loadSingleLessonData } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;
  const user = await getSessionUser();

  const data =
    user && courseId !== 'offline' && lessonId !== 'offline'
      ? await loadSingleLessonData(user.id, courseId, lessonId)
      : {
          course: null,
          units: [],
          lessons: [],
          lesson: null,
          reports: [],
          dbError: null,
        };

  return (
    <OfflineAuthGate>
      <LessonWorkspaceClient
        userId={user?.id ?? ''}
        courseId={courseId}
        lessonId={lessonId}
        initialCourse={data.course}
        initialUnits={data.units}
        initialLessons={data.lessons}
        initialLesson={data.lesson}
        initialReports={data.reports}
        dbError={data.dbError}
      />
    </OfflineAuthGate>
  );
}
