import { useState } from 'react';
import {
  Search,
  Filter,
  MoreHorizontal,
  Mail,
  TrendingUp,
  TrendingDown,
  Clock,
  Award,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatCard } from '@/components/ui/StatCard';
import { cn } from '@/lib/utils';

const students = [
  {
    id: '1',
    name: 'Lucas Martin',
    email: 'lucas.martin@email.com',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face',
    course: 'Python pour Data Science',
    progress: 85,
    lastActive: '2025-01-20',
    enrolledAt: '2024-11-15',
    status: 'active',
  },
  {
    id: '2',
    name: 'Emma Bernard',
    email: 'emma.bernard@email.com',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop&crop=face',
    course: 'Machine Learning Fondamentaux',
    progress: 62,
    lastActive: '2025-01-19',
    enrolledAt: '2024-12-01',
    status: 'active',
  },
  {
    id: '3',
    name: 'Hugo Petit',
    email: 'hugo.petit@email.com',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=face',
    course: 'Python pour Data Science',
    progress: 100,
    lastActive: '2025-01-18',
    enrolledAt: '2024-10-20',
    status: 'completed',
  },
  {
    id: '4',
    name: 'Léa Dubois',
    email: 'lea.dubois@email.com',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop&crop=face',
    course: 'Deep Learning avec TensorFlow',
    progress: 23,
    lastActive: '2025-01-10',
    enrolledAt: '2025-01-05',
    status: 'inactive',
  },
  {
    id: '5',
    name: 'Nathan Moreau',
    email: 'nathan.moreau@email.com',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face',
    course: 'Machine Learning Fondamentaux',
    progress: 45,
    lastActive: '2025-01-17',
    enrolledAt: '2024-12-15',
    status: 'active',
  },
  {
    id: '6',
    name: 'Chloé Lefebvre',
    email: 'chloe.lefebvre@email.com',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=face',
    course: 'Python pour Data Science',
    progress: 78,
    lastActive: '2025-01-20',
    enrolledAt: '2024-11-01',
    status: 'active',
  },
];

export default function InstructorStudents() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive' | 'completed'>('all');

  const filteredStudents = students.filter((student) => {
    const matchesSearch =
      student.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.course.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filter === 'all' || student.status === filter;
    return matchesSearch && matchesFilter;
  });

  const stats = {
    total: students.length,
    active: students.filter((s) => s.status === 'active').length,
    completed: students.filter((s) => s.status === 'completed').length,
    avgProgress: Math.round(students.reduce((acc, s) => acc + s.progress, 0) / students.length),
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">Apprenants</h1>
          <p className="text-muted-foreground mt-1">
            Suivez la progression de vos apprenants.
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total apprenants"
            value={stats.total.toLocaleString()}
            icon={Users}
            variant="primary"
          />
          <StatCard
            title="Actifs (7 jours)"
            value={stats.active}
            icon={TrendingUp}
            variant="success"
            trend={{ value: 12, isPositive: true }}
          />
          <StatCard
            title="Ont terminé"
            value={stats.completed}
            icon={Award}
            variant="warning"
          />
          <StatCard
            title="Progression moyenne"
            value={`${stats.avgProgress}%`}
            icon={Clock}
          />
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Rechercher un apprenant..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 pl-10 pr-4 rounded-lg bg-card border border-border text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex gap-2">
            {(['all', 'active', 'inactive', 'completed'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn(
                  'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                  filter === f
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card border border-border hover:bg-secondary'
                )}
              >
                {f === 'all' ? 'Tous' : f === 'active' ? 'Actifs' : f === 'inactive' ? 'Inactifs' : 'Terminé'}
              </button>
            ))}
          </div>
        </div>

        {/* Students Table */}
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-secondary/50">
                <tr>
                  <th className="text-left px-6 py-4 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Apprenant
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Cours
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Progression
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Dernière activité
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Statut
                  </th>
                  <th className="text-right px-6 py-4 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredStudents.map((student) => (
                  <tr key={student.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={student.avatar}
                          alt={student.name}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                        <div>
                          <p className="font-medium text-foreground">{student.name}</p>
                          <p className="text-sm text-muted-foreground">{student.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-foreground">{student.course}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 min-w-[120px]">
                        <ProgressBar
                          value={student.progress}
                          size="sm"
                          variant={student.progress === 100 ? 'success' : 'primary'}
                          className="w-20"
                        />
                        <span className="text-sm text-muted-foreground">
                          {student.progress}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-muted-foreground">
                        {new Date(student.lastActive).toLocaleDateString('fr-FR')}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={cn(
                          'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium',
                          student.status === 'active' && 'bg-success/10 text-success',
                          student.status === 'inactive' && 'bg-destructive/10 text-destructive',
                          student.status === 'completed' && 'bg-primary/10 text-primary'
                        )}
                      >
                        {student.status === 'active' && 'Actif'}
                        {student.status === 'inactive' && 'Inactif'}
                        {student.status === 'completed' && 'Terminé'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button className="p-2 hover:bg-secondary rounded-lg transition-colors">
                          <Mail className="w-4 h-4 text-muted-foreground" />
                        </button>
                        <button className="p-2 hover:bg-secondary rounded-lg transition-colors">
                          <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {filteredStudents.length === 0 && (
          <div className="text-center py-12">
            <div className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">
              Aucun apprenant trouvé
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Modifiez vos filtres de recherche.
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
