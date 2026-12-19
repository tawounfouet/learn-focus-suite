import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Download, Euro, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { ChartCard } from "@/components/common/ChartCard";
import { QueryState } from "@/components/common/QueryState";
import { ProgressBar } from "@/components/common/ProgressBar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useInstructorAnalytics } from "@/hooks/queries";
import { chartTheme, tooltipFormatter } from "@/lib/chart-theme";
import { downloadCsv } from "@/lib/csv";
import { formatMoney, formatMonthShort, formatNumber, NBSP } from "@/lib/format";

const PERIODS = { 3: "3 derniers mois", 6: "6 derniers mois", 12: "12 derniers mois" } as const;

export default function Analytics() {
  const [months, setMonths] = useState<3 | 6 | 12>(6);
  const query = useInstructorAnalytics(months);

  return (
    <>
      <PageHeader
        title="Statistiques"
        description="L'activité de vos cours sur la période choisie."
        actions={
          <>
            <Select value={String(months)} onValueChange={(v) => setMonths(Number(v) as 3 | 6 | 12)}>
              <SelectTrigger className="w-52" aria-label="Période analysée">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PERIODS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              disabled={!query.data}
              onClick={() =>
                query.data &&
                downloadCsv(
                  `statistiques-${months}-mois.csv`,
                  ["Mois", "Inscriptions", "Cours terminés", "Revenus (€)"],
                  query.data.monthly.map((m) => [m.key, m.enrollments, m.completions, m.revenue]),
                )
              }
            >
              <Download aria-hidden="true" />
              Exporter en CSV
            </Button>
          </>
        }
      />
      <QueryState query={query}>
        {({ monthly, totals, distribution, perCourse }) => {
          const series = monthly.map((m) => ({
            month: formatMonthShort(new Date(m.date)),
            inscriptions: m.enrollments,
            terminés: m.completions,
            revenus: m.revenue,
          }));
          return (
            <div
              className={query.isFetching ? "opacity-70 transition-opacity" : undefined}
              aria-busy={query.isFetching}
            >
              <section aria-label="Totaux de la période" className="grid gap-4 sm:grid-cols-3">
                <StatCard
                  title="Inscriptions"
                  value={formatNumber(totals.enrollments)}
                  subtitle={PERIODS[months]}
                  icon={UserPlus}
                  tone="primary"
                />
                <StatCard
                  title="Cours terminés"
                  value={formatNumber(totals.completions)}
                  subtitle={PERIODS[months]}
                  icon={CheckCircle2}
                  tone="success"
                />
                <StatCard
                  title="Revenus"
                  value={formatMoney(totals.revenue)}
                  subtitle={PERIODS[months]}
                  icon={Euro}
                />
              </section>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Inscriptions et cours terminés"
                  subtitle="Par mois"
                  summary={`Par mois : ${series.map((s) => `${s.month} ${s.inscriptions} inscriptions, ${s.terminés} terminés`).join(" ; ")}.`}
                  table={{
                    headers: ["Mois", "Inscriptions", "Terminés"],
                    rows: series.map((s) => [s.month, s.inscriptions, s.terminés]),
                  }}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart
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
                      <Tooltip {...chartTheme.tooltip} />
                      <Legend wrapperStyle={{ fontSize: 13 }} />
                      <Line
                        type="monotone"
                        dataKey="inscriptions"
                        name="Inscriptions"
                        stroke={chartTheme.series[0]}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="terminés"
                        name="Cours terminés"
                        stroke={chartTheme.series[1]}
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard
                  title="Revenus"
                  subtitle="Par mois, cours payants"
                  summary={`Revenus par mois : ${series.map((s) => `${s.month} ${formatMoney(s.revenus)}`).join(", ")}.`}
                  table={{
                    headers: ["Mois", "Revenus"],
                    rows: series.map((s) => [s.month, formatMoney(s.revenus)]),
                  }}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      accessibilityLayer={false}
                      data={series}
                      margin={{ top: 5, right: 10, left: 0, bottom: 0 }}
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
                        tickFormatter={(v: number) => `${formatNumber(v)}${NBSP}€`}
                        width={70}
                      />
                      <Tooltip {...chartTheme.tooltip} formatter={tooltipFormatter(formatMoney, "Revenus")} />
                      <Bar
                        dataKey="revenus"
                        name="Revenus"
                        fill={chartTheme.series[2]}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard
                  title="Avancement des apprenants"
                  subtitle="Toutes périodes, par tranche de progression"
                  summary={`Répartition : ${distribution.map((d) => `${d.label} : ${d.count}`).join(", ")}.`}
                  table={{
                    headers: ["Progression", "Apprenants"],
                    rows: distribution.map((d) => [d.label, d.count]),
                  }}
                >
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart
                      accessibilityLayer={false}
                      data={distribution}
                      layout="vertical"
                      margin={{ top: 0, right: 20, left: 10, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} horizontal={false} />
                      <XAxis
                        type="number"
                        tick={chartTheme.axisTick}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        tick={chartTheme.axisTick}
                        axisLine={false}
                        tickLine={false}
                        width={80}
                      />
                      <Tooltip {...chartTheme.tooltip} formatter={tooltipFormatter((v) => v, "Apprenants")} />
                      <Bar
                        dataKey="count"
                        name="Apprenants"
                        fill={chartTheme.series[0]}
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

                <section aria-labelledby="per-course-title" className="card-flat p-5 sm:p-6">
                  <h2 id="per-course-title" className="mb-4 font-semibold text-foreground">
                    Performance par cours publié
                  </h2>
                  {perCourse.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucun cours publié.</p>
                  ) : (
                    <div className="relative overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-muted-foreground">
                            <th scope="col" className="py-2 pr-3 font-medium">
                              Cours
                            </th>
                            <th scope="col" className="py-2 pr-3 text-right font-medium">
                              Apprenants
                            </th>
                            <th scope="col" className="py-2 pr-3 font-medium">
                              Complétion
                            </th>
                            <th scope="col" className="py-2 text-right font-medium">
                              Note
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {perCourse.map((c) => (
                            <tr key={c.id}>
                              <th scope="row" className="py-3 pr-3 text-left font-medium text-foreground">
                                {c.title}
                              </th>
                              <td className="py-3 pr-3 text-right tabular-nums">
                                {formatNumber(c.learners)}
                              </td>
                              <td className="py-3 pr-3">
                                <div className="flex items-center gap-2">
                                  <ProgressBar
                                    value={c.completionRate}
                                    size="sm"
                                    label={`Complétion de ${c.title}`}
                                    className="w-20"
                                  />
                                  <span className="tabular-nums">
                                    {c.completionRate}
                                    {NBSP}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 text-right tabular-nums">
                                {c.rating !== null ? c.rating.toLocaleString("fr-FR") : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </div>
          );
        }}
      </QueryState>
    </>
  );
}
