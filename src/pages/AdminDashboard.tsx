import {
  Users,
  BookOpen,
  DollarSign,
  TrendingUp,
  UserPlus,
  MoreHorizontal,
  CheckCircle,
  Clock,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { StatCard } from '@/components/ui/StatCard';
import { ChartCard } from '@/components/ui/ChartCard';
import { Button } from '@/components/ui/button';
import { adminStats, adminRevenueData, recentUsers, courses } from '@/mock/data';
import { cn } from '@/lib/utils';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';

export default function AdminDashboard() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Administration
            </h1>
            <p className="text-muted-foreground mt-1">
              Vue d'ensemble de la plateforme.
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline">Exporter les données</Button>
            <Button className="btn-primary gap-2">
              <UserPlus className="w-4 h-4" />
              Ajouter un utilisateur
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Utilisateurs totaux"
            value={adminStats.totalUsers.toLocaleString()}
            subtitle={`+${adminStats.newUsersThisMonth.toLocaleString()} ce mois`}
            icon={Users}
            variant="primary"
            trend={{ value: 12, isPositive: true }}
          />
          <StatCard
            title="Cours publiés"
            value={adminStats.totalCourses}
            subtitle={`+${adminStats.coursesPublishedThisMonth} ce mois`}
            icon={BookOpen}
            trend={{ value: 5, isPositive: true }}
          />
          <StatCard
            title="Utilisateurs actifs"
            value={adminStats.activeUsers.toLocaleString()}
            subtitle="30 derniers jours"
            icon={TrendingUp}
            variant="success"
          />
          <StatCard
            title="Revenus totaux"
            value={`${(adminStats.totalRevenue / 1000000).toFixed(2)}M€`}
            icon={DollarSign}
            variant="success"
            trend={{ value: 18, isPositive: true }}
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Revenue Chart */}
          <ChartCard
            title="Évolution des revenus"
            subtitle="6 derniers mois"
          >
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={adminRevenueData}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="hsl(142, 76%, 36%)"
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor="hsl(142, 76%, 36%)"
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
                  tickFormatter={(value) => `${value / 1000}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(0, 0%, 100%)',
                    border: '1px solid hsl(220, 13%, 91%)',
                    borderRadius: '8px',
                  }}
                  formatter={(value: number) => [`${value.toLocaleString()}€`, 'Revenus']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(142, 76%, 36%)"
                  strokeWidth={2}
                  fill="url(#colorRevenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Users Chart */}
          <ChartCard
            title="Nouveaux utilisateurs"
            subtitle="6 derniers mois"
          >
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={adminRevenueData}>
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
                <Bar
                  dataKey="users"
                  fill="hsl(213, 100%, 41%)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Tables Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Users */}
          <div className="card-flat overflow-hidden">
            <div className="p-6 border-b border-border flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">
                Utilisateurs récents
              </h2>
              <Button variant="outline" size="sm">
                Voir tout
              </Button>
            </div>
            <div className="divide-y divide-border">
              {recentUsers.map((user) => (
                <div
                  key={user.id}
                  className="flex items-center gap-4 p-4 hover:bg-secondary/30 transition-colors"
                >
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="w-10 h-10 rounded-full object-cover"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {user.name}
                    </p>
                    <p className="text-sm text-muted-foreground truncate">
                      {user.email}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'text-xs px-2 py-1 rounded-full capitalize',
                      user.role === 'learner' && 'bg-accent text-accent-foreground',
                      user.role === 'instructor' && 'bg-success/10 text-success',
                      user.role === 'admin' && 'bg-warning/10 text-warning'
                    )}
                  >
                    {user.role === 'learner'
                      ? 'Apprenant'
                      : user.role === 'instructor'
                      ? 'Formateur'
                      : 'Admin'}
                  </span>
                  <button className="p-2 hover:bg-secondary rounded-lg transition-colors">
                    <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Course Status */}
          <div className="card-flat overflow-hidden">
            <div className="p-6 border-b border-border flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">
                Statut des formations
              </h2>
              <Button variant="outline" size="sm">
                Voir tout
              </Button>
            </div>
            <div className="divide-y divide-border">
              {courses.slice(0, 5).map((course, idx) => {
                const status =
                  idx === 0
                    ? 'published'
                    : idx === 1
                    ? 'review'
                    : idx === 2
                    ? 'draft'
                    : 'published';

                return (
                  <div
                    key={course.id}
                    className="flex items-center gap-4 p-4 hover:bg-secondary/30 transition-colors"
                  >
                    <img
                      src={course.thumbnail}
                      alt={course.title}
                      className="w-16 h-10 rounded-lg object-cover flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {course.title}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {course.instructor}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {status === 'published' && (
                        <span className="flex items-center gap-1 text-xs text-success bg-success/10 px-2 py-1 rounded-full">
                          <CheckCircle className="w-3 h-3" />
                          Publié
                        </span>
                      )}
                      {status === 'review' && (
                        <span className="flex items-center gap-1 text-xs text-warning bg-warning/10 px-2 py-1 rounded-full">
                          <Clock className="w-3 h-3" />
                          En révision
                        </span>
                      )}
                      {status === 'draft' && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary px-2 py-1 rounded-full">
                          <XCircle className="w-3 h-3" />
                          Brouillon
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
