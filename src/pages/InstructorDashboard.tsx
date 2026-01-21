import {
  BookOpen,
  Users,
  Star,
  DollarSign,
  TrendingUp,
  Plus,
  MoreHorizontal,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { StatCard } from '@/components/ui/StatCard';
import { ChartCard } from '@/components/ui/ChartCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Button } from '@/components/ui/button';
import { instructorStats, instructorCoursesData } from '@/mock/data';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';

const weeklyData = [
  { day: 'Lun', views: 245 },
  { day: 'Mar', views: 312 },
  { day: 'Mer', views: 287 },
  { day: 'Jeu', views: 421 },
  { day: 'Ven', views: 389 },
  { day: 'Sam', views: 198 },
  { day: 'Dim', views: 156 },
];

export default function InstructorDashboard() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Espace Formateur
            </h1>
            <p className="text-muted-foreground mt-1">
              Gérez vos cours et suivez vos performances.
            </p>
          </div>
          <Button className="btn-primary gap-2">
            <Plus className="w-4 h-4" />
            Créer un cours
          </Button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Cours publiés"
            value={instructorStats.totalCourses}
            icon={BookOpen}
            variant="primary"
          />
          <StatCard
            title="Apprenants totaux"
            value={instructorStats.totalStudents.toLocaleString()}
            subtitle={`${instructorStats.activeStudents.toLocaleString()} actifs`}
            icon={Users}
            trend={{ value: 8, isPositive: true }}
          />
          <StatCard
            title="Note moyenne"
            value={instructorStats.averageRating}
            subtitle="Sur 5 étoiles"
            icon={Star}
            variant="warning"
          />
          <StatCard
            title="Revenus totaux"
            value={`${instructorStats.totalRevenue.toLocaleString()}€`}
            icon={DollarSign}
            variant="success"
            trend={{ value: 15, isPositive: true }}
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Completion Rate Chart */}
          <ChartCard
            title="Taux de complétion par cours"
            subtitle="Pourcentage d'apprenants ayant terminé"
          >
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={instructorCoursesData} layout="vertical">
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(220, 13%, 91%)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fill: 'hsl(220, 10%, 46%)', fontSize: 12 }}
                  axisLine={{ stroke: 'hsl(220, 13%, 91%)' }}
                  domain={[0, 100]}
                  tickFormatter={(value) => `${value}%`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fill: 'hsl(220, 10%, 46%)', fontSize: 11 }}
                  axisLine={{ stroke: 'hsl(220, 13%, 91%)' }}
                  width={120}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(0, 0%, 100%)',
                    border: '1px solid hsl(220, 13%, 91%)',
                    borderRadius: '8px',
                  }}
                  formatter={(value: number) => [`${value}%`, 'Complétion']}
                />
                <Bar
                  dataKey="completion"
                  fill="hsl(213, 100%, 41%)"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Weekly Views */}
          <ChartCard
            title="Vues cette semaine"
            subtitle="Nombre de vues sur vos cours"
          >
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={weeklyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 13%, 91%)" />
                <XAxis
                  dataKey="day"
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
                <Line
                  type="monotone"
                  dataKey="views"
                  stroke="hsl(142, 76%, 36%)"
                  strokeWidth={2}
                  dot={{ fill: 'hsl(142, 76%, 36%)', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Courses Table */}
        <div className="card-flat overflow-hidden">
          <div className="p-6 border-b border-border flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Mes cours</h2>
            <Button variant="outline" size="sm">
              Voir tout
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-secondary/50">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Cours
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Apprenants
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Complétion
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Note
                  </th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {instructorCoursesData.map((course, idx) => (
                  <tr key={idx} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-6 py-4">
                      <span className="font-medium text-foreground">
                        {course.name}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {course.students.toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <ProgressBar
                          value={course.completion}
                          size="sm"
                          className="w-24"
                        />
                        <span className="text-sm text-muted-foreground">
                          {course.completion}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 fill-warning text-warning" />
                        <span className="text-foreground">{course.rating}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="p-2 hover:bg-secondary rounded-lg transition-colors">
                        <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
