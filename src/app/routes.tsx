import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, useParams, type RouteObject } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { RequireRole } from "@/components/layout/RequireRole";
import type { Role } from "@/domain/types";
import { isLiveApi } from "@/lib/runtime";
import { AuthGate, FullPageSpinner, GuestOnly, VisitorAllowed } from "@/session/LiveSession";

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
const LessonEditor = lazy(() => import("@/pages/studio/LessonEditor"));
const LessonPreview = lazy(() => import("@/pages/studio/LessonPreview"));
const Students = lazy(() => import("@/pages/instructor/Students"));
const Analytics = lazy(() => import("@/pages/instructor/Analytics"));
const AdminDashboard = lazy(() => import("@/pages/admin/Dashboard"));
const AdminUsers = lazy(() => import("@/pages/admin/Users"));
const Moderation = lazy(() => import("@/pages/admin/Moderation"));
const Reports = lazy(() => import("@/pages/admin/Reports"));
const AdminReviews = lazy(() => import("@/pages/admin/Reviews"));
const AdminPayments = lazy(() => import("@/pages/admin/Payments"));
const AuditLog = lazy(() => import("@/pages/admin/AuditLog"));
const Login = lazy(() => import("@/pages/auth/Login"));
const Register = lazy(() => import("@/pages/auth/Register"));
const ForgotPassword = lazy(() => import("@/pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/auth/ResetPassword"));
const VerifyEmail = lazy(() => import("@/pages/auth/VerifyEmail"));
const VerifyCertificate = lazy(() => import("@/pages/VerifyCertificate"));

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

// Avec l'API réelle, l'application exige une session ; la démo n'a pas d'écran de connexion.
// Pages hors de la coquille : leur propre Suspense (chargement à la demande).
const standalone = (page: ReactNode) => <Suspense fallback={<FullPageSpinner />}>{page}</Suspense>;
const signedIn = (page: ReactNode) => (isLiveApi ? <AuthGate>{page}</AuthGate> : page);
const guest = (page: ReactNode) => standalone(<GuestOnly>{page}</GuestOnly>);
// Leçons publiques : consultables sans compte avec l'API réelle (aperçu).
const visitorAllowed = (page: ReactNode) => (isLiveApi ? <VisitorAllowed>{page}</VisitorAllowed> : page);

const authRoutes: RouteObject[] = isLiveApi
  ? [
      { path: "/login", element: guest(<Login />) },
      { path: "/register", element: guest(<Register />) },
      { path: "/forgot-password", element: guest(<ForgotPassword />) },
      { path: "/reset-password", element: standalone(<ResetPassword />) },
      { path: "/verify-email", element: standalone(<VerifyEmail />) },
    ]
  : [];

export const routes: RouteObject[] = [
  ...authRoutes,
  // Vérification publique d'un certificat : sans compte, dans les deux modes.
  { path: "/verify/:code", element: standalone(<VerifyCertificate />) },
  {
    // Aperçu d'une leçon du Studio : pleine page, réservé au formateur.
    path: "/studio/lessons/:lessonId/preview",
    element: standalone(signedIn(guard("instructor", <LessonPreview />))),
  },
  {
    // Le lecteur de leçon a sa propre mise en page plein écran ; ouvert aux visiteurs.
    path: "/courses/:courseId/learn/:lessonId",
    element: standalone(visitorAllowed(<LessonPlayer />)),
  },
  {
    element: signedIn(<AppShell />),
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
      { path: "studio/lessons/:lessonId", element: guard("instructor", <LessonEditor />) },
      { path: "instructor/students", element: guard("instructor", <Students />) },
      { path: "instructor/analytics", element: guard("instructor", <Analytics />) },

      { path: "admin", element: guard("admin", <AdminDashboard />) },
      { path: "admin/users", element: guard("admin", <AdminUsers />) },
      { path: "admin/courses", element: guard("admin", <Moderation />) },
      { path: "admin/reports", element: guard("admin", <Reports />) },
      { path: "admin/reviews", element: guard("admin", <AdminReviews />) },
      { path: "admin/payments", element: guard("admin", <AdminPayments />) },
      { path: "admin/audit", element: guard("admin", <AuditLog />) },

      { path: "course/:id", element: <LegacyCourseRedirect /> },
      { path: "lesson/:id", element: <LegacyLessonRedirect /> },
      { path: "instructor/courses/create", element: <Navigate to="/instructor/courses/new" replace /> },

      { path: "*", element: <NotFound /> },
    ],
  },
];
