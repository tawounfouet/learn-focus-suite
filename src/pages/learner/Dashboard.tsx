import { Link } from "react-router";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Award, BookOpen, Clock, Flame, GraduationCap, Target } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { CourseCard } from "@/components/common/CourseCard";
import { ChartCard } from "@/components/common/ChartCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { PageSkeleton } from "@/components/common/Skeletons";
import { Button } from "@/components/ui/button";
import {
  useCatalog,
  useCertificates,
  useCurrentUser,
  useLearnerDashboard,
  useMyCourses,
} from "@/hooks/queries";
import { chartTheme, tooltipFormatter } from "@/lib/chart-theme";
import { formatDate, formatDuration, formatMonthShort, formatNumber, NBSP, plural } from "@/lib/format";

export default function LearnerDashboard() {
  const user = useCurrentUser();
  const dashboard = useLearnerDashboard();
  const myCourses = useMyCourses();
  const catalog = useCatalog();
  const certificates = useCertificates();

  const firstQueries = [user, dashboard, myCourses];
  if (firstQueries.some((q) => q.isPending)) return <PageSkeleton />;
  const failed = firstQueries.find((q) => q.isError);
  if (failed)
    return <ErrorState error={failed.error} onRetry={() => firstQueries.forEach((q) => q.refetch())} />;

  const { overview, monthly } = dashboard.data!;
  const inProgress = myCourses.data!.filter((c) => !c.enrollment.completedAt);
  const enrolledIds = new Set(myCourses.data!.map((c) => c.course.id));
  const recommended = (catalog.data ?? [])
    .filter((c) => !enrolledIds.has(c.course.id))
    .sort((a, b) => b.learnerCount - a.learnerCount)
    .slice(0, 2);
  const chartData = monthly.map((m) => ({ month: formatMonthShort(new Date(m.date)), heures: m.hours }));

  return (
    <>
      <PageHeader
        title={`Bonjour, ${user.data!.firstName}${NBSP}!`}
        documentTitle="Tableau de bord"
        description="Reprenez votre apprentissage là où vous l'avez laissé."
        actions={
          <Button asChild>
            <Link to="/catalog">Explorer le catalogue</Link>
          </Button>
        }
      />

      <section aria-label="Vos indicateurs" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Cours en cours"
          value={overview.inProgress}
          subtitle={plural(overview.completed, "cours terminé", "cours terminés")}
          icon={BookOpen}
          tone="primary"
        />
        <StatCard
          title="Progression moyenne"
          value={`${overview.averageProgress}${NBSP}%`}
          subtitle="Sur vos cours en cours"
          icon={Target}
          tone="success"
        />
        <StatCard
          title="Temps d'apprentissage"
          value={formatDuration(overview.minutesThisMonth)}
          subtitle="Ce mois-ci"
          icon={Clock}
          trend={overview.minutesTrend}
          trendLabel="vs même période le mois dernier"
        />
        <StatCard
          title="Série en cours"
          value={plural(overview.streak, "jour")}
          subtitle={
            overview.streak > 0
              ? "Continuez sur cette lancée !"
              : "Terminez une leçon aujourd'hui pour démarrer une série."
          }
          icon={Flame}
          tone="warning"
        />
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section aria-labelledby="resume-title" className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="resume-title" className="text-lg font-semibold text-foreground">
              Reprendre l'apprentissage
            </h2>
            {inProgress.length > 2 && (
              <Link
                to="/my-courses"
                className="rounded text-sm font-medium text-primary hover:underline focus-ring"
              >
                Voir mes {inProgress.length} cours
              </Link>
            )}
          </div>
          {inProgress.length === 0 ? (
            <div className="card-flat">
              <EmptyState
                icon={GraduationCap}
                title="Aucun cours en cours"
                description="Inscrivez-vous à un cours du catalogue pour commencer à apprendre."
                action={
                  <Button asChild>
                    <Link to="/catalog">Parcourir le catalogue</Link>
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {inProgress.slice(0, 2).map((c) => (
                <CourseCard key={c.course.id} item={c} variant="progress" priority />
              ))}
            </div>
          )}
        </section>

        <ChartCard
          title="Activité mensuelle"
          subtitle="Heures d'apprentissage sur 6 mois"
          summary={`Heures d'apprentissage par mois : ${chartData.map((d) => `${d.month} ${d.heures} h`).join(", ")}.`}
          table={{
            headers: ["Mois", "Heures"],
            rows: chartData.map((d) => [d.month, d.heures.toLocaleString("fr-FR")]),
          }}
        >
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart
              accessibilityLayer={false}
              data={chartData}
              margin={{ top: 5, right: 5, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="learner-hours" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={chartTheme.series[0]} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={chartTheme.series[0]} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
              <XAxis
                dataKey="month"
                tick={chartTheme.axisTick}
                axisLine={{ stroke: chartTheme.grid }}
                tickLine={false}
              />
              <YAxis tick={chartTheme.axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                {...chartTheme.tooltip}
                formatter={tooltipFormatter((v) => `${v.toLocaleString("fr-FR")}${NBSP}h`, "Temps")}
              />
              <Area
                type="monotone"
                dataKey="heures"
                stroke={chartTheme.series[0]}
                strokeWidth={2}
                fill="url(#learner-hours)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section aria-labelledby="certs-title" className="card-flat p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="certs-title" className="text-lg font-semibold text-foreground">
              Certificats obtenus
            </h2>
            <Award className="h-5 w-5 text-primary" aria-hidden="true" />
          </div>
          {certificates.data && certificates.data.length > 0 ? (
            <ul className="space-y-3">
              {certificates.data.slice(0, 3).map((c) => (
                <li key={c.certificate.id}>
                  <Link
                    to={`/certificates/${c.certificate.id}`}
                    className="flex items-center gap-3 rounded-lg border border-border bg-accent/40 p-3 hover:bg-accent focus-ring"
                  >
                    <span
                      className="gradient-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                      aria-hidden="true"
                    >
                      <Award className="h-5 w-5 text-white" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {c.course.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Obtenu le {formatDate(c.certificate.issuedAt)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Terminez un cours pour obtenir votre premier certificat.
            </p>
          )}
          <Link
            to="/certificates"
            className="mt-4 block rounded text-center text-sm font-medium text-primary hover:underline focus-ring"
          >
            Voir tous les certificats ({formatNumber(overview.certificates)})
          </Link>
        </section>

        <section aria-labelledby="reco-title" className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="reco-title" className="text-lg font-semibold text-foreground">
              Recommandé pour vous
            </h2>
            <Link
              to="/catalog"
              className="rounded text-sm font-medium text-primary hover:underline focus-ring"
            >
              Tout le catalogue
            </Link>
          </div>
          {recommended.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {recommended.map((c) => (
                <CourseCard key={c.course.id} item={c} />
              ))}
            </div>
          ) : (
            <p className="card-flat p-6 text-sm text-muted-foreground">
              Vous suivez déjà tous les cours du catalogue. Bravo !
            </p>
          )}
        </section>
      </div>
    </>
  );
}
