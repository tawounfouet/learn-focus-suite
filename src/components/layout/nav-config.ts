import {
  Award,
  BarChart3,
  BookOpen,
  CreditCard,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LineChart,
  Settings,
  MessageSquareWarning,
  ScrollText,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/domain/types";

export interface NavItem {
  icon: LucideIcon;
  label: string;
  to: string;
  /** Actif uniquement sur l'URL exacte (tableaux de bord). */
  end?: boolean;
}

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  learner: [
    { icon: LayoutDashboard, label: "Tableau de bord", to: "/", end: true },
    { icon: BookOpen, label: "Mes cours", to: "/my-courses" },
    { icon: GraduationCap, label: "Catalogue", to: "/catalog" },
    { icon: Award, label: "Certificats", to: "/certificates" },
  ],
  instructor: [
    { icon: LayoutDashboard, label: "Tableau de bord", to: "/instructor", end: true },
    { icon: BookOpen, label: "Mes cours", to: "/instructor/courses" },
    { icon: Users, label: "Apprenants", to: "/instructor/students" },
    { icon: LineChart, label: "Statistiques", to: "/instructor/analytics" },
  ],
  admin: [
    { icon: LayoutDashboard, label: "Tableau de bord", to: "/admin", end: true },
    { icon: Users, label: "Utilisateurs", to: "/admin/users" },
    { icon: ShieldCheck, label: "Modération", to: "/admin/courses" },
    { icon: MessageSquareWarning, label: "Avis", to: "/admin/reviews" },
    { icon: CreditCard, label: "Paiements", to: "/admin/payments" },
    { icon: BarChart3, label: "Rapports", to: "/admin/reports" },
    { icon: ScrollText, label: "Journal d'audit", to: "/admin/audit" },
  ],
};

export const SECONDARY_NAV: NavItem[] = [
  { icon: Settings, label: "Paramètres", to: "/settings" },
  { icon: HelpCircle, label: "Aide", to: "/help" },
];
