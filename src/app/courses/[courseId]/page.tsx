import { OfflineAuthGate } from '@/components/OfflineAuthGate';
import { CourseDetailClient } from '@/components/courses/CourseDetailClient';
import { getSessionUser } from '@/lib/auth';
import { loadSingleCourseData } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const user = await getSessionUser();

  const data =
    user && courseId !== 'offline'
      ? await loadSingleCourseData(user.id, courseId)
      : {
          course: null,
          units: [],
          lessons: [],
          reports: [],
          dbError: null,
        };

  return (
    <OfflineAuthGate>
      <CourseDetailClient
        userId={user?.id ?? ''}
        courseId={courseId}
        initialCourse={data.course}
        initialUnits={data.units}
        initialLessons={data.lessons}
        initialReports={data.reports}
        dbError={data.dbError}
      />
    </OfflineAuthGate>
  );
}
