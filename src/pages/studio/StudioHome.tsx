import AdminDashboard from "@/pages/admin/Dashboard";
import InstructorDashboard from "@/pages/instructor/Dashboard";
import { useDemoSession } from "@/session/DemoSession";

/** Accueil du Studio : le tableau de bord du rôle (formateur ou administrateur). */
export default function StudioHome() {
  const { role } = useDemoSession();
  return role === "admin" ? <AdminDashboard /> : <InstructorDashboard />;
}
