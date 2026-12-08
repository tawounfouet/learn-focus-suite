import { lazy, type ReactNode } from "react";
import { Navigate, useParams, type RouteObject } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { RequireRole } from "@/components/layout/RequireRole";
import type { Role } from "@/domain/types";

// Pages chargées à la demande : le bundle initial ne contient que la coquille.
const LearnerDashboard = lazy(() => import("@/pages/learner/Dashboard"));
const MyCourses = lazy(() => import("@/pages/learner/MyCourses"));
const Certificates = lazy(() => import("@/pages/learner/Certificates"));
const CertificateView = lazy(() => import("@/pages/learner/CertificateView"));
const Catalog = lazy(() => import("@/pages/Catalog"));
const CourseDetail = lazy(() => import("@/pages/CourseDetail"));
const LessonPlayer = lazy(() => import("@/pages/lesson/LessonPlayer"));
const ResumeCourse = lazy(() => import("@/pages/lesson/ResumeCourse"));
const Profile = lazy(() => import("@/pages/Profile"));
const Settings = lazy(() => import("@/pages/Settings"));
const Help = lazy(() => import("@/pages/Help"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const InstructorDashboard = lazy(() => import("@/pages/instructor/Dashboard"));
const InstructorCourses = lazy(() => import("@/pages/instructor/Courses"));
const CourseEditor = lazy(() => import("@/pages/instructor/CourseEditor"));
const Students = lazy(() => import("@/pages/instructor/Students"));
const Analytics = lazy(() => import("@/pages/instructor/Analytics"));
const AdminDashboard = lazy(() => import("@/pages/admin/Dashboard"));
const AdminUsers = lazy(() => import("@/pages/admin/Users"));
const Moderation = lazy(() => import("@/pages/admin/Moderation"));
const Reports = lazy(() => import("@/pages/admin/Reports"));

const guard = (role: Role, page: ReactNode) => <RequireRole role={role}>{page}</RequireRole>;

// Redirections des anciennes URL de la maquette.
function LegacyCourseRedirect() {
  const { id } = useParams();
  return <Navigate to={`/courses/${id}`} replace />;
}
function LegacyLessonRedirect() {
  const { id } = useParams();
  return <Navigate to={`/courses/${id}/learn`} replace />;
}

export const routes: RouteObject[] = [
  {
    // Le lecteur de leçon a sa propre mise en page plein écran.
    path: "/courses/:courseId/learn/:lessonId",
    element: <LessonPlayer />,
  },
  {
    element: <AppShell />,
    children: [
      { index: true, element: guard("learner", <LearnerDashboard />) },
      { path: "my-courses", element: guard("learner", <MyCourses />) },
      { path: "certificates", element: guard("learner", <Certificates />) },
      { path: "certificates/:certificateId", element: <CertificateView /> },
      { path: "catalog", element: <Catalog /> },
      { path: "courses/:courseId", element: <CourseDetail /> },
      { path: "courses/:courseId/learn", element: <ResumeCourse /> },
      { path: "profile", element: <Profile /> },
      { path: "settings", element: <Settings /> },
      { path: "help", element: <Help /> },

      { path: "instructor", element: guard("instructor", <InstructorDashboard />) },
      { path: "instructor/courses", element: guard("instructor", <InstructorCourses />) },
      { path: "instructor/courses/new", element: guard("instructor", <CourseEditor />) },
      { path: "instructor/courses/:courseId/edit", element: guard("instructor", <CourseEditor />) },
      { path: "instructor/students", element: guard("instructor", <Students />) },
      { path: "instructor/analytics", element: guard("instructor", <Analytics />) },

      { path: "admin", element: guard("admin", <AdminDashboard />) },
      { path: "admin/users", element: guard("admin", <AdminUsers />) },
      { path: "admin/courses", element: guard("admin", <Moderation />) },
      { path: "admin/reports", element: guard("admin", <Reports />) },

      { path: "course/:id", element: <LegacyCourseRedirect /> },
      { path: "lesson/:id", element: <LegacyLessonRedirect /> },
      { path: "instructor/courses/create", element: <Navigate to="/instructor/courses/new" replace /> },

      { path: "*", element: <NotFound /> },
    ],
  },
];
