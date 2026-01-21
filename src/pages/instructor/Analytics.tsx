import {
  TrendingUp,
  Users,
  DollarSign,
  Eye,
  Clock,
  Star,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { StatCard } from '@/components/ui/StatCard';
import { ChartCard } from '@/components/ui/ChartCard';
import { Button } from '@/components/ui/button';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

const revenueData = [
  { month: 'Jan', revenue: 4200, students: 120 },
  { month: 'Fév', revenue: 5100, students: 145 },
  { month: 'Mar', revenue: 4800, students: 132 },
  { month: 'Avr', revenue: 6200, students: 178 },
  { month: 'Mai', revenue: 7100, students: 195 },
  { month: 'Juin', revenue: 8500, students: 220 },
];

const coursePerformance = [
  { name: 'Python Data Science', students: 12540, completion: 78, rating: 4.8, revenue: 45600 },
  { name: 'ML Fondamentaux', students: 9850, completion: 72, rating: 4.8, revenue: 38200 },
  { name: 'Deep Learning', students: 6420, completion: 65, rating: 4.7, revenue: 28900 },
  { name: 'NLP Avancé', students: 4200, completion: 58, rating: 4.6, revenue: 18500 },
];

const engagementData = [
  { day: 'Lun', views: 1245, completions: 45 },
  { day: 'Mar', views: 1520, completions: 52 },
  { day: 'Mer', views: 1380, completions: 48 },
  { day: 'Jeu', views: 1890, completions: 67 },
  { day: 'Ven', views: 1650, completions: 58 },
  { day: 'Sam', views: 980, completions: 32 },
  { day: 'Dim', views: 750, completions: 25 },
];

const sourceData = [
  { name: 'Recherche organique', value: 45, color: 'hsl(213, 100%, 41%)' },
  { name: 'Réseaux sociaux', value: 25, color: 'hsl(142, 76%, 36%)' },
  { name: 'Email marketing', value: 18, color: 'hsl(38, 92%, 50%)' },
  { name: 'Recommandations', value: 12, color: 'hsl(280, 65%, 60%)' },
];

export default function InstructorAnalytics() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Analytics</h1>
            <p className="text-muted-foreground mt-1">
              Analysez les performances de vos cours.
            </p>
          </div>
          <div className="flex gap-3">
            <select className="h-10 px-4 rounded-lg bg-card border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
              <option>30 derniers jours</option>
              <option>90 derniers jours</option>
              <option>Cette année</option>
              <option>Tout</option>
            </select>
            <Button variant="outline">Exporter</Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Revenus totaux"
            value="125,4k€"
            subtitle="Ce mois : 8,5k€"
            icon={DollarSign}
            variant="success"
            trend={{ value: 18, isPositive: true }}
          />
          <StatCard
            title="Apprenants totaux"
            value="32,8k"
            subtitle="Nouveaux : 1,2k"
            icon={Users}
            variant="primary"
            trend={{ value: 12, isPositive: true }}
          />
          <StatCard
            title="Vues totales"
            value="156k"
            subtitle="Cette semaine : 8,4k"
            icon={Eye}
            trend={{ value: 5, isPositive: true }}
          />
          <StatCard
            title="Temps moyen"
            value="24 min"
            subtitle="Par session"
            icon={Clock}
            trend={{ value: 3, isPositive: false }}
          />
        </div>

        {/* Charts Row 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Revenue Chart */}
          <ChartCard
            title="Revenus & Inscriptions"
            subtitle="Évolution sur 6 mois"
          >
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={revenueData}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(142, 76%, 36%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(142, 76%, 36%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 13%, 91%)" />
                <XAxis
                  dataKey="month"
                  tick={{ fill: 'hsl(220, 10%, 46%)', fontSize: 12 }}
                  axisLine={{ stroke: 'hsl(220, 13%, 91%)' }}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: 'hsl(220, 10%, 46%)', fontSize: 12 }}
                  axisLine={{ stroke: 'hsl(220, 13%, 91%)' }}
                  tickFormatter={(value) => `${value / 1000}k€`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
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
                  yAxisId="left"
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(142, 76%, 36%)"
                  strokeWidth={2}
                  fill="url(#colorRevenue)"
                  name="Revenus (€)"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="students"
                  stroke="hsl(213, 100%, 41%)"
                  strokeWidth={2}
                  dot={{ fill: 'hsl(213, 100%, 41%)', strokeWidth: 2 }}
                  name="Inscriptions"
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Engagement Chart */}
          <ChartCard
            title="Engagement hebdomadaire"
            subtitle="Vues et complétions de leçons"
          >
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={engagementData}>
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
                <Legend />
                <Bar dataKey="views" fill="hsl(213, 100%, 41%)" radius={[4, 4, 0, 0]} name="Vues" />
                <Bar dataKey="completions" fill="hsl(142, 76%, 36%)" radius={[4, 4, 0, 0]} name="Complétions" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Charts Row 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Traffic Sources */}
          <ChartCard title="Sources de trafic" subtitle="D'où viennent vos apprenants">
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={sourceData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {sourceData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(0, 0%, 100%)',
                    border: '1px solid hsl(220, 13%, 91%)',
                    borderRadius: '8px',
                  }}
                  formatter={(value: number) => [`${value}%`, 'Part']}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="mt-4 space-y-2">
              {sourceData.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-muted-foreground">{item.name}</span>
                  </div>
                  <span className="font-medium text-foreground">{item.value}%</span>
                </div>
              ))}
            </div>
          </ChartCard>

          {/* Course Performance */}
          <div className="lg:col-span-2 card-flat overflow-hidden">
            <div className="p-6 border-b border-border">
              <h3 className="font-semibold text-foreground">Performance par cours</h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                Comparaison des métriques clés
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-secondary/50">
                  <tr>
                    <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase">
                      Cours
                    </th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase">
                      Apprenants
                    </th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase">
                      Complétion
                    </th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase">
                      Note
                    </th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-muted-foreground uppercase">
                      Revenus
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {coursePerformance.map((course) => (
                    <tr key={course.name} className="hover:bg-secondary/30 transition-colors">
                      <td className="px-6 py-4 font-medium text-foreground">
                        {course.name}
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">
                        {course.students.toLocaleString()}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-2 bg-secondary rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full"
                              style={{ width: `${course.completion}%` }}
                            />
                          </div>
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
                      <td className="px-6 py-4 font-medium text-foreground">
                        {(course.revenue / 1000).toFixed(1)}k€
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
