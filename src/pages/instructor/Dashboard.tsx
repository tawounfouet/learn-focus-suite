import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BookOpen, Euro, Plus, Star, TrendingUp, Users } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { ChartCard } from "@/components/common/ChartCard";
import { QueryState } from "@/components/common/QueryState";
import { CourseCover } from "@/components/common/CourseCover";
import { UserAvatar } from "@/components/common/UserAvatar";
import { ProgressBar } from "@/components/common/ProgressBar";
import { Button } from "@/components/ui/button";
import { useCurrentUser, useInstructorDashboard } from "@/hooks/queries";
import { chartTheme } from "@/lib/chart-theme";
import { fullName } from "@/domain/selectors";
import { formatMoney, formatMonthShort, formatNumber, formatRelative, NBSP, plural } from "@/lib/format";

export default function InstructorDashboard() {
  const user = useCurrentUser();
  const query = useInstructorDashboard();
  return (
    <>
      <PageHeader
        title={user.data ? `Bonjour, ${user.data.firstName}${NBSP}!` : "Tableau de bord"}
        documentTitle="Tableau de bord formateur"
        description="Suivez l'activité de vos cours et de vos apprenants."
        actions={
          <Button asChild>
            <Link to="/studio/courses/new">
              <Plus aria-hidden="true" />
              Créer un cours
            </Link>
          </Button>
        }
      />
      <QueryState query={query}>
        {({ overview, monthly, courses, recentComments }) => {
          const chartData = monthly.map((m) => ({
            month: formatMonthShort(new Date(m.date)),
            inscriptions: m.enrollments,
            terminés: m.completions,
          }));
          return (
            <>
              <section
                aria-label="Indicateurs"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <StatCard
                  title="Cours"
                  value={overview.totalCourses}
                  subtitle={`${plural(overview.publishedCourses, "publié", "publiés")}`}
                  icon={BookOpen}
                  tone="primary"
                />
                <StatCard
                  title="Apprenants"
                  value={formatNumber(overview.totalLearners)}
                  subtitle={`${formatNumber(overview.activeLearners)} actifs sur 30 jours`}
                  icon={Users}
                  tone="success"
                />
                <StatCard
                  title="Note moyenne"
                  value={
                    overview.averageRating !== null
                      ? `${overview.averageRating.toLocaleString("fr-FR")}${NBSP}/${NBSP}5`
                      : "-"
                  }
                  subtitle={`Taux de complétion : ${overview.completionRate}${NBSP}%`}
                  icon={Star}
                  tone="warning"
                />
                <StatCard
                  title="Revenus"
                  value={formatMoney(overview.revenue)}
                  subtitle={`${formatMoney(overview.revenueInPeriod)} sur 30 jours`}
                  icon={Euro}
                />
              </section>

              <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
                <ChartCard
                  className="lg:col-span-2"
                  title="Inscriptions et cours terminés"
                  subtitle="6 derniers mois, tous vos cours"
                  summary={`Par mois : ${chartData.map((d) => `${d.month} ${d.inscriptions} inscriptions et ${d.terminés} cours terminés`).join(", ")}.`}
                  table={{
                    headers: ["Mois", "Inscriptions", "Terminés"],
                    rows: chartData.map((d) => [d.month, d.inscriptions, d.terminés]),
                  }}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      accessibilityLayer={false}
                      data={chartData}
                      margin={{ top: 5, right: 5, left: -20, bottom: 0 }}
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
                      <Tooltip {...chartTheme.tooltip} />
                      <Legend wrapperStyle={{ fontSize: 13 }} />
                      <Bar
                        dataKey="inscriptions"
                        name="Inscriptions"
                        fill={chartTheme.series[0]}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="terminés"
                        name="Cours terminés"
                        fill={chartTheme.series[1]}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

                <section aria-labelledby="comments-title" className="card-flat p-5 sm:p-6">
                  <h2 id="comments-title" className="mb-4 font-semibold text-foreground">
                    Derniers commentaires
                  </h2>
                  {recentComments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucun commentaire récent.</p>
                  ) : (
                    <ul className="space-y-4">
                      {recentComments.map((c) => (
                        <li key={c.id} className="flex gap-3">
                          <UserAvatar user={c.author} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm">
                              <span className="font-medium text-foreground">{fullName(c.author)}</span>{" "}
                              <span className="text-xs text-muted-foreground">
                                {formatRelative(c.createdAt)}
                              </span>
                            </p>
                            <p className="line-clamp-2 text-sm text-muted-foreground">{c.body}</p>
                            <Link
                              to={`/courses/${c.lesson.courseId}/learn/${c.lesson.id}`}
                              className="rounded text-xs font-medium text-primary hover:underline focus-ring"
                            >
                              Répondre dans « {c.lesson.title} »
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <section aria-labelledby="perf-title" className="mt-8">
                <div className="mb-4 flex items-center justify-between">
                  <h2 id="perf-title" className="text-lg font-semibold text-foreground">
                    Vos cours publiés
                  </h2>
                  <Link
                    to="/studio/courses"
                    className="rounded text-sm font-medium text-primary hover:underline focus-ring"
                  >
                    Gérer mes cours
                  </Link>
                </div>
                {courses.length === 0 ? (
                  <p className="card-flat p-6 text-sm text-muted-foreground">
                    Aucun cours publié pour l'instant.
                  </p>
                ) : (
                  <ul className="grid gap-4 md:grid-cols-2">
                    {courses.map((c) => (
                      <li key={c.course.id} className="card-flat flex gap-4 p-4">
                        <CourseCover
                          src={c.course.coverUrl}
                          title={c.course.title}
                          className="h-20 w-28 shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/courses/${c.course.id}`}
                            className="rounded font-medium text-foreground hover:text-primary focus-ring"
                          >
                            {c.course.title}
                          </Link>
                          <p className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
                            <span>{plural(c.learnerCount, "apprenant")}</span>
                            <span className="flex items-center gap-1">
                              <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden="true" />
                              {c.course.rating.toLocaleString("fr-FR")}
                            </span>
                          </p>
                          <div className="mt-2 flex items-center gap-2">
                            <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                            <ProgressBar
                              value={c.completionRate}
                              size="sm"
                              label={`Taux de complétion de ${c.course.title}`}
                              className="max-w-40"
                            />
                            <span className="text-xs text-muted-foreground">
                              {c.completionRate}
                              {NBSP}% terminent
                            </span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          );
        }}
      </QueryState>
    </>
  );
}
