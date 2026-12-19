import { Link } from "react-router";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BookOpen, Download, Euro, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { ChartCard } from "@/components/common/ChartCard";
import { QueryState } from "@/components/common/QueryState";
import { UserAvatar } from "@/components/common/UserAvatar";
import { CourseCover } from "@/components/common/CourseCover";
import { CourseStatusBadge, Pill } from "@/components/common/Badges";
import { Button } from "@/components/ui/button";
import { useAdminDashboard } from "@/hooks/queries";
import { getAdminReports } from "@/data/api";
import { chartTheme, tooltipFormatter } from "@/lib/chart-theme";
import { downloadCsv } from "@/lib/csv";
import { ROLE_LABELS } from "@/domain/labels";
import { fullName } from "@/domain/selectors";
import {
  formatMoney,
  formatMoneyCompact,
  formatMonthShort,
  formatNumber,
  formatRelative,
  NBSP,
  plural,
} from "@/lib/format";

async function exportAll() {
  const reports = await getAdminReports(12);
  downloadCsv(
    "learnhub-activite-12-mois.csv",
    ["Mois", "Nouveaux utilisateurs", "Inscriptions", "Cours terminés", "Revenus (€)"],
    reports.monthly.map((m) => [m.key, m.newUsers, m.enrollments, m.completions, m.revenue]),
  );
}

export default function AdminDashboard() {
  const query = useAdminDashboard();
  return (
    <>
      <PageHeader
        title="Administration"
        description="Vue d'ensemble de la plateforme."
        actions={
          <>
            <Button variant="outline" onClick={exportAll}>
              <Download aria-hidden="true" />
              Exporter les données
            </Button>
            <Button asChild>
              <Link to="/studio/users?new=1">Ajouter un utilisateur</Link>
            </Button>
          </>
        }
      />
      <QueryState query={query}>
        {({ overview, monthly, recentUsers, latestCourses }) => {
          const series = monthly.map((m) => ({
            month: formatMonthShort(new Date(m.date)),
            revenus: m.revenue,
            utilisateurs: m.newUsers,
          }));
          return (
            <>
              {overview.pendingReviews > 0 && (
                <div
                  role="status"
                  className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4"
                >
                  <ShieldCheck className="h-5 w-5 text-warning-strong" aria-hidden="true" />
                  <p className="flex-1 text-sm text-foreground">
                    {plural(overview.pendingReviews, "cours attend", "cours attendent")} votre validation.
                  </p>
                  <Button asChild size="sm">
                    <Link to="/studio/moderation">Ouvrir la modération</Link>
                  </Button>
                </div>
              )}
              <section
                aria-label="Indicateurs"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <StatCard
                  title="Utilisateurs"
                  value={formatNumber(overview.totalUsers)}
                  subtitle={
                    overview.newUsersThisMonth
                      ? `+${formatNumber(overview.newUsersThisMonth)} ce mois-ci`
                      : "Aucune inscription ce mois-ci"
                  }
                  icon={Users}
                  tone="primary"
                  trend={overview.newUsersTrend}
                  trendLabel="d'inscriptions vs même période le mois dernier"
                />
                <StatCard
                  title="Cours publiés"
                  value={overview.publishedCourses}
                  subtitle={
                    overview.publishedThisMonth
                      ? `+${overview.publishedThisMonth} ce mois-ci`
                      : "Aucune publication ce mois-ci"
                  }
                  icon={BookOpen}
                />
                <StatCard
                  title="Utilisateurs actifs"
                  value={formatNumber(overview.activeUsers30d)}
                  subtitle="Sur les 30 derniers jours"
                  icon={TrendingUp}
                  tone="success"
                />
                <StatCard
                  title="Revenus"
                  value={formatMoney(overview.revenueTotal)}
                  subtitle={`${formatMoney(overview.revenueThisMonth)} ce mois-ci`}
                  icon={Euro}
                  trend={overview.revenueTrend}
                  trendLabel="vs même période le mois dernier"
                />
              </section>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Revenus"
                  subtitle="6 derniers mois"
                  summary={`Revenus par mois : ${series.map((s) => `${s.month} ${formatMoney(s.revenus)}`).join(", ")}.`}
                  table={{
                    headers: ["Mois", "Revenus"],
                    rows: series.map((s) => [s.month, formatMoney(s.revenus)]),
                  }}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <AreaChart
                      accessibilityLayer={false}
                      data={series}
                      margin={{ top: 5, right: 10, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="admin-revenue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={chartTheme.series[1]} stopOpacity={0.3} />
                          <stop offset="95%" stopColor={chartTheme.series[1]} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={chartTheme.axisTick}
                        axisLine={{ stroke: chartTheme.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={chartTheme.axisTick}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => formatMoneyCompact(v)}
                        width={70}
                      />
                      <Tooltip {...chartTheme.tooltip} formatter={tooltipFormatter(formatMoney, "Revenus")} />
                      <Area
                        type="monotone"
                        dataKey="revenus"
                        stroke={chartTheme.series[1]}
                        strokeWidth={2}
                        fill="url(#admin-revenue)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard
                  title="Nouveaux utilisateurs"
                  subtitle="6 derniers mois"
                  summary={`Nouveaux utilisateurs par mois : ${series.map((s) => `${s.month} ${s.utilisateurs}`).join(", ")}.`}
                  table={{
                    headers: ["Mois", "Nouveaux utilisateurs"],
                    rows: series.map((s) => [s.month, s.utilisateurs]),
                  }}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      accessibilityLayer={false}
                      data={series}
                      margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={chartTheme.axisTick}
                        axisLine={{ stroke: chartTheme.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={chartTheme.axisTick}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        {...chartTheme.tooltip}
                        formatter={tooltipFormatter((v) => v, "Nouveaux utilisateurs")}
                      />
                      <Bar dataKey="utilisateurs" fill={chartTheme.series[0]} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section aria-labelledby="recent-users-title" className="card-flat overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border p-5">
                    <h2 id="recent-users-title" className="font-semibold text-foreground">
                      Derniers inscrits
                    </h2>
                    <Button asChild variant="outline" size="sm">
                      <Link to="/studio/users">Tous les utilisateurs</Link>
                    </Button>
                  </div>
                  <ul className="divide-y divide-border">
                    {recentUsers.map((u) => (
                      <li key={u.id} className="flex items-center gap-3 p-4">
                        <UserAvatar user={u} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">{fullName(u)}</p>
                          <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                        </div>
                        <div className="text-right">
                          <Pill
                            tone={
                              u.role === "learner"
                                ? "primary"
                                : u.role === "instructor"
                                  ? "success"
                                  : "warning"
                            }
                          >
                            {ROLE_LABELS[u.role]}
                          </Pill>
                          <p className="mt-1 text-xs text-muted-foreground">{formatRelative(u.joinedAt)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
                <section aria-labelledby="latest-courses-title" className="card-flat overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border p-5">
                    <h2 id="latest-courses-title" className="font-semibold text-foreground">
                      Formations récemment modifiées
                    </h2>
                    <Button asChild variant="outline" size="sm">
                      <Link to="/studio/moderation">Modération</Link>
                    </Button>
                  </div>
                  <ul className="divide-y divide-border">
                    {latestCourses.map((c) => (
                      <li key={c.course.id} className="flex items-center gap-3 p-4">
                        <CourseCover
                          src={c.course.coverUrl}
                          title={c.course.title}
                          className="h-10 w-16 shrink-0 rounded-md"
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/courses/${c.course.id}`}
                            className="block truncate rounded font-medium text-foreground hover:text-primary focus-ring"
                          >
                            {c.course.title}
                          </Link>
                          <p className="truncate text-sm text-muted-foreground">
                            {fullName(c.instructor)} · {plural(c.learnerCount, "apprenant")}
                          </p>
                        </div>
                        <CourseStatusBadge status={c.course.status} />
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
              <p className="mt-6 text-center text-xs text-muted-foreground">
                Chiffres calculés à partir des données de démonstration{NBSP}: ils évoluent avec vos actions.
              </p>
            </>
          );
        }}
      </QueryState>
    </>
  );
}
