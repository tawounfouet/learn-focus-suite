import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  GraduationCap,
  Award,
  Users,
  BarChart3,
  Settings,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { currentUser } from '@/mock/data';
import { useSidebarContext } from './DashboardLayout';

interface NavItem {
  icon: React.ElementType;
  label: string;
  path: string;
  badge?: number;
}

const learnerNav: NavItem[] = [
  { icon: LayoutDashboard, label: 'Tableau de bord', path: '/' },
  { icon: BookOpen, label: 'Mes cours', path: '/my-courses' },
  { icon: GraduationCap, label: 'Catalogue', path: '/catalog' },
  { icon: Award, label: 'Certificats', path: '/certificates' },
];

const instructorNav: NavItem[] = [
  { icon: LayoutDashboard, label: 'Tableau de bord', path: '/instructor' },
  { icon: BookOpen, label: 'Mes cours', path: '/instructor/courses' },
  { icon: Users, label: 'Apprenants', path: '/instructor/students' },
  { icon: BarChart3, label: 'Analytics', path: '/instructor/analytics' },
];

const adminNav: NavItem[] = [
  { icon: LayoutDashboard, label: 'Tableau de bord', path: '/admin' },
  { icon: Users, label: 'Utilisateurs', path: '/admin/users' },
  { icon: BookOpen, label: 'Formations', path: '/admin/courses' },
  { icon: BarChart3, label: 'Rapports', path: '/admin/reports' },
];

const bottomNav: NavItem[] = [
  { icon: Settings, label: 'Paramètres', path: '/settings' },
  { icon: HelpCircle, label: 'Aide', path: '/help' },
];

export function Sidebar() {
  const { collapsed, setCollapsed } = useSidebarContext();
  const location = useLocation();

  const getNavItems = () => {
    if (location.pathname.startsWith('/admin')) return adminNav;
    if (location.pathname.startsWith('/instructor')) return instructorNav;
    return learnerNav;
  };

  const navItems = getNavItems();

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-40 h-screen bg-sidebar border-r border-sidebar-border flex flex-col transition-all duration-300 ease-in-out',
        collapsed ? 'w-[72px]' : 'w-64'
      )}
    >
      {/* Logo */}
      <div className={cn(
        'h-16 flex items-center border-b border-sidebar-border px-4',
        collapsed ? 'justify-center' : 'justify-between'
      )}>
        {!collapsed && (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-lg text-foreground">LearnHub</span>
          </div>
        )}
        {collapsed && (
          <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-primary-foreground" />
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            'p-1.5 rounded-lg hover:bg-sidebar-accent transition-colors',
            collapsed && 'absolute -right-3 top-6 bg-sidebar border border-sidebar-border shadow-sm'
          )}
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4 text-sidebar-foreground" />
          ) : (
            <ChevronLeft className="w-4 h-4 text-sidebar-foreground" />
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              cn(
                'nav-item',
                isActive && 'nav-item-active',
                collapsed && 'justify-center px-0'
              )
            }
          >
            <item.icon className={cn('w-5 h-5 flex-shrink-0', collapsed && 'mx-auto')} />
            {!collapsed && <span>{item.label}</span>}
            {!collapsed && item.badge && (
              <span className="ml-auto badge-primary">{item.badge}</span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Role Switcher (for demo) */}
      {!collapsed && (
        <div className="px-3 py-2">
          <div className="p-3 rounded-lg bg-accent/50 border border-border">
            <p className="text-xs text-muted-foreground mb-2">Démo : Changer de vue</p>
            <div className="flex gap-1">
              <NavLink
                to="/"
                className={({ isActive }) =>
                  cn(
                    'flex-1 text-xs py-1.5 px-2 rounded text-center transition-colors',
                    isActive && !location.pathname.startsWith('/instructor') && !location.pathname.startsWith('/admin')
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-secondary'
                  )
                }
              >
                Apprenant
              </NavLink>
              <NavLink
                to="/instructor"
                className={({ isActive }) =>
                  cn(
                    'flex-1 text-xs py-1.5 px-2 rounded text-center transition-colors',
                    location.pathname.startsWith('/instructor')
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-secondary'
                  )
                }
              >
                Formateur
              </NavLink>
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  cn(
                    'flex-1 text-xs py-1.5 px-2 rounded text-center transition-colors',
                    location.pathname.startsWith('/admin')
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-secondary'
                  )
                }
              >
                Admin
              </NavLink>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <div className="p-3 space-y-1 border-t border-sidebar-border">
        {bottomNav.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              cn(
                'nav-item',
                isActive && 'nav-item-active',
                collapsed && 'justify-center px-0'
              )
            }
          >
            <item.icon className={cn('w-5 h-5 flex-shrink-0', collapsed && 'mx-auto')} />
            {!collapsed && <span>{item.label}</span>}
          </NavLink>
        ))}
      </div>

      {/* User Profile */}
      <div className={cn(
        'p-3 border-t border-sidebar-border',
        collapsed && 'flex justify-center'
      )}>
        <div className={cn(
          'flex items-center gap-3 p-2 rounded-lg hover:bg-sidebar-accent transition-colors cursor-pointer',
          collapsed && 'p-0'
        )}>
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-9 h-9 rounded-full object-cover ring-2 ring-border"
          />
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{currentUser.name}</p>
              <p className="text-xs text-muted-foreground truncate">{currentUser.email}</p>
            </div>
          )}
          {!collapsed && (
            <LogOut className="w-4 h-4 text-muted-foreground hover:text-foreground transition-colors" />
          )}
        </div>
      </div>
    </aside>
  );
}
