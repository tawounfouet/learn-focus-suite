import { Navigate, useParams } from "react-router";
import { QueryState } from "@/components/common/QueryState";
import { useCourse } from "@/hooks/queries";

/** `/courses/:id/learn` : ouvre la prochaine leçon à suivre. */
export default function ResumeCourse() {
  const { courseId = "" } = useParams();
  const query = useCourse(courseId);
  return (
    <QueryState query={query}>
      {(data) =>
        data.nextLessonId ? (
          <Navigate to={`/courses/${courseId}/learn/${data.nextLessonId}`} replace />
        ) : (
          <Navigate to={`/courses/${courseId}`} replace />
        )
      }
    </QueryState>
  );
}
