import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  MoreHorizontal,
  Edit,
  Eye,
  Trash2,
  Users,
  Star,
  Clock,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const instructorCourses = [
  {
    id: '1',
    title: 'Python pour Data Science',
    thumbnail: 'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=400&h=250&fit=crop',
    students: 12540,
    rating: 4.8,
    revenue: 45600,
    status: 'published',
    lastUpdated: '2025-01-15',
    lessons: 48,
    duration: '24h',
  },
  {
    id: '2',
    title: 'Machine Learning Fondamentaux',
    thumbnail: 'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=400&h=250&fit=crop',
    students: 9850,
    rating: 4.8,
    revenue: 38200,
    status: 'published',
    lastUpdated: '2025-01-10',
    lessons: 42,
    duration: '28h',
  },
  {
    id: '3',
    title: 'Deep Learning avec TensorFlow',
    thumbnail: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=400&h=250&fit=crop',
    students: 6420,
    rating: 4.7,
    revenue: 28900,
    status: 'published',
    lastUpdated: '2025-01-05',
    lessons: 36,
    duration: '22h',
  },
  {
    id: '4',
    title: 'NLP Avancé',
    thumbnail: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=400&h=250&fit=crop',
    students: 0,
    rating: 0,
    revenue: 0,
    status: 'draft',
    lastUpdated: '2025-01-18',
    lessons: 12,
    duration: '8h',
  },
  {
    id: '5',
    title: 'Computer Vision Pratique',
    thumbnail: 'https://images.unsplash.com/photo-1561736778-92e52a7769ef?w=400&h=250&fit=crop',
    students: 0,
    rating: 0,
    revenue: 0,
    status: 'review',
    lastUpdated: '2025-01-17',
    lessons: 28,
    duration: '18h',
  },
];

export default function InstructorMyCourses() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'published' | 'draft' | 'review'>('all');

  const filteredCourses = instructorCourses.filter((course) => {
    const matchesSearch = course.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filter === 'all' || course.status === filter;
    return matchesSearch && matchesFilter;
  });

  const stats = {
    total: instructorCourses.length,
    published: instructorCourses.filter((c) => c.status === 'published').length,
    draft: instructorCourses.filter((c) => c.status === 'draft').length,
    review: instructorCourses.filter((c) => c.status === 'review').length,
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Mes cours</h1>
            <p className="text-muted-foreground mt-1">
              Gérez et suivez vos formations.
            </p>
          </div>
          <Link to="/instructor/courses/create">
            <Button className="btn-primary gap-2">
              <Plus className="w-4 h-4" />
              Créer un cours
            </Button>
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total', value: stats.total, color: 'bg-primary/10 text-primary' },
            { label: 'Publiés', value: stats.published, color: 'bg-success/10 text-success' },
            { label: 'Brouillons', value: stats.draft, color: 'bg-secondary text-muted-foreground' },
            { label: 'En révision', value: stats.review, color: 'bg-warning/10 text-warning' },
          ].map((stat) => (
            <div key={stat.label} className="card-flat p-4">
              <p className="text-sm text-muted-foreground">{stat.label}</p>
              <p className="text-2xl font-bold text-foreground mt-1">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Rechercher un cours..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 pl-10 pr-4 rounded-lg bg-card border border-border text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex gap-2">
            {(['all', 'published', 'draft', 'review'] as const).map((f) => (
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
                {f === 'all' ? 'Tous' : f === 'published' ? 'Publiés' : f === 'draft' ? 'Brouillons' : 'En révision'}
              </button>
            ))}
          </div>
        </div>

        {/* Courses Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
            <div key={course.id} className="card-elevated overflow-hidden group">
              <div className="relative">
                <img
                  src={course.thumbnail}
                  alt={course.title}
                  className="w-full h-40 object-cover"
                />
                <div className="absolute top-3 right-3">
                  <span
                    className={cn(
                      'px-2 py-1 rounded-full text-xs font-medium',
                      course.status === 'published' && 'bg-success text-success-foreground',
                      course.status === 'draft' && 'bg-secondary text-muted-foreground',
                      course.status === 'review' && 'bg-warning text-warning-foreground'
                    )}
                  >
                    {course.status === 'published' && 'Publié'}
                    {course.status === 'draft' && 'Brouillon'}
                    {course.status === 'review' && 'En révision'}
                  </span>
                </div>
              </div>

              <div className="p-4">
                <h3 className="font-semibold text-foreground line-clamp-1">
                  {course.title}
                </h3>

                <div className="flex items-center gap-4 mt-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    {course.duration}
                  </span>
                  <span>{course.lessons} leçons</span>
                </div>

                {course.status === 'published' && (
                  <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-border">
                    <div className="text-center">
                      <p className="text-lg font-semibold text-foreground">
                        {course.students.toLocaleString()}
                      </p>
                      <p className="text-xs text-muted-foreground">Apprenants</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-semibold text-foreground flex items-center justify-center gap-1">
                        <Star className="w-4 h-4 fill-warning text-warning" />
                        {course.rating}
                      </p>
                      <p className="text-xs text-muted-foreground">Note</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-semibold text-foreground">
                        {(course.revenue / 1000).toFixed(1)}k€
                      </p>
                      <p className="text-xs text-muted-foreground">Revenus</p>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 mt-4">
                  <Link to={`/instructor/courses/${course.id}/edit`} className="flex-1">
                    <Button variant="outline" size="sm" className="w-full gap-2">
                      <Edit className="w-4 h-4" />
                      Modifier
                    </Button>
                  </Link>
                  <Button variant="outline" size="sm" className="gap-2">
                    <Eye className="w-4 h-4" />
                  </Button>
                  <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {filteredCourses.length === 0 && (
          <div className="text-center py-12">
            <div className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center mx-auto mb-4">
              <Search className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">
              Aucun cours trouvé
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Modifiez vos filtres ou créez un nouveau cours.
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
