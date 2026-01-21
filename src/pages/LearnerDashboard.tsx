import {
  BookOpen,
  Target,
  Award,
  Clock,
  Flame,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { StatCard } from '@/components/ui/StatCard';
import { CourseCard } from '@/components/ui/CourseCard';
import { ChartCard } from '@/components/ui/ChartCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import {
  courses,
  learnerStats,
  certificates,
  monthlyProgressData,
} from '@/mock/data';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export default function LearnerDashboard() {
  const activeCourses = courses.filter(
    (c) => c.progress !== undefined && c.progress > 0 && c.progress < 100
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Bienvenue, Marie 👋
            </h1>
            <p className="text-muted-foreground mt-1">
              Continuez votre apprentissage là où vous l'avez laissé.
            </p>
          </div>
          <Link
            to="/catalog"
            className="px-4 py-2 rounded-lg btn-primary font-medium"
          >
            Explorer les cours
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Cours en cours"
            value={learnerStats.coursesInProgress}
            icon={BookOpen}
            variant="primary"
          />
          <StatCard
            title="Progression globale"
            value={`${learnerStats.totalProgress}%`}
            subtitle="Moyenne sur tous les cours"
            icon={Target}
            variant="success"
          />
          <StatCard
            title="Heures d'apprentissage"
            value={learnerStats.hoursLearned}
            subtitle="Ce mois-ci"
            icon={Clock}
            trend={{ value: 12, isPositive: true }}
          />
          <StatCard
            title="Série en cours"
            value={`${learnerStats.streak} jours`}
            subtitle="Continuez ainsi !"
            icon={Flame}
            variant="warning"
          />
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Active Courses */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">
                Reprendre l'apprentissage
              </h2>
              <Link
                to="/my-courses"
                className="text-sm text-primary font-medium hover:underline"
              >
                Voir tout
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeCourses.slice(0, 2).map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  variant="progress"
                />
              ))}
            </div>
          </div>

          {/* Progress Chart */}
          <div className="lg:col-span-1">
            <ChartCard
              title="Activité mensuelle"
              subtitle="Heures d'apprentissage"
            >
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={monthlyProgressData}>
                  <defs>
                    <linearGradient id="colorHeures" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="hsl(213, 100%, 41%)"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="hsl(213, 100%, 41%)"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 13%, 91%)" />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: 'hsl(220, 10%, 46%)', fontSize: 12 }}
                    axisLine={{ stroke: 'hsl(220, 13%, 91%)' }}
                  />
                  <YAxis
                    tick={{ fill: 'hsl(220, 10%, 46%)', fontSize: 12 }}
                    axisLine={{ stroke: 'hsl(220, 13%, 91%)' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(0, 0%, 100%)',
                      border: '1px solid hsl(220, 13%, 91%)',
                      borderRadius: '8px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="heures"
                    stroke="hsl(213, 100%, 41%)"
                    strokeWidth={2}
                    fill="url(#colorHeures)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        {/* Certificates & Recommended */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Certificates */}
          <div className="card-flat p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-foreground">
                Certificats obtenus
              </h2>
              <Award className="w-5 h-5 text-primary" />
            </div>
            <div className="space-y-3">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="flex items-center gap-3 p-3 rounded-lg bg-accent/50 border border-border"
                >
                  <div className="w-10 h-10 rounded-lg gradient-primary flex items-center justify-center flex-shrink-0">
                    <Award className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {cert.courseName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(cert.completedAt).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <Link
              to="/certificates"
              className="block mt-4 text-center text-sm text-primary font-medium hover:underline"
            >
              Voir tous les certificats
            </Link>
          </div>

          {/* Recommended Courses */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-foreground">
                Recommandé pour vous
              </h2>
              <TrendingUp className="w-5 h-5 text-primary" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {courses
                .filter((c) => !c.progress || c.progress === 0)
                .slice(0, 2)
                .map((course) => (
                  <CourseCard key={course.id} course={course} />
                ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
