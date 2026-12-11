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
import { Download } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { ChartCard } from "@/components/common/ChartCard";
import { QueryState } from "@/components/common/QueryState";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdminReports } from "@/hooks/queries";
import { chartTheme } from "@/lib/chart-theme";
import { downloadCsv } from "@/lib/csv";
import { formatMoney, formatMoneyCompact, formatMonthShort, formatNumber, NBSP } from "@/lib/format";

const PERIODS = { 3: "3 derniers mois", 6: "6 derniers mois", 12: "12 derniers mois" } as const;
type Months = keyof typeof PERIODS;

export default function Reports() {
  const [months, setMonths] = useState<Months>(6);
  const query = useAdminReports(months);
  return (
    <>
      <PageHeader
        title="Rapports"
        description="Inscriptions, complétion et revenus de la plateforme."
        actions={
          <Select value={String(months)} onValueChange={(v) => setMonths(Number(v) as Months)}>
            <SelectTrigger className="w-52" aria-label="Période du rapport">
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
        }
      />
      <QueryState query={query}>
        {({ monthly, perCourse }) => {
          const series = monthly.map((m) => ({
            month: formatMonthShort(new Date(m.date)),
            key: m.key,
            inscriptions: m.enrollments,
            terminés: m.completions,
            revenus: m.revenue,
            utilisateurs: m.newUsers,
          }));
          const csvButton = (filename: string, headers: string[], rows: (string | number)[][]) => (
            <Button variant="outline" size="sm" onClick={() => downloadCsv(filename, headers, rows)}>
              <Download aria-hidden="true" />
              CSV
            </Button>
          );
          return (
            <div className="space-y-6" aria-busy={query.isFetching}>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Inscriptions et complétion"
                  subtitle={PERIODS[months]}
                  summary={`Par mois : ${series.map((s) => `${s.month} ${s.inscriptions} inscriptions et ${s.terminés} cours terminés`).join(" ; ")}.`}
                  table={{
                    headers: ["Mois", "Inscriptions", "Terminés"],
                    rows: series.map((s) => [s.month, s.inscriptions, s.terminés]),
                  }}
                  action={csvButton(
                    `inscriptions-${months}-mois.csv`,
                    ["Mois", "Inscriptions", "Cours terminés"],
                    series.map((s) => [s.key, s.inscriptions, s.terminés]),
                  )}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={series} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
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
                  subtitle={PERIODS[months]}
                  summary={`Revenus par mois : ${series.map((s) => `${s.month} ${formatMoney(s.revenus)}`).join(", ")}.`}
                  table={{
                    headers: ["Mois", "Revenus"],
                    rows: series.map((s) => [s.month, formatMoney(s.revenus)]),
                  }}
                  action={csvButton(
                    `revenus-${months}-mois.csv`,
                    ["Mois", "Revenus (€)"],
                    series.map((s) => [s.key, s.revenus]),
                  )}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={series} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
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
                      <Tooltip
                        {...chartTheme.tooltip}
                        formatter={(v: number) => [formatMoney(v), "Revenus"]}
                      />
                      <Bar dataKey="revenus" fill={chartTheme.series[2]} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>

              <section aria-labelledby="per-course-report" className="card-flat p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 id="per-course-report" className="font-semibold text-foreground">
                    Cours publiés (toutes périodes)
                  </h2>
                  {csvButton(
                    "cours-publies.csv",
                    ["Cours", "Formateur", "Apprenants", "Complétion (%)", "Revenus (€)"],
                    perCourse.map((c) => [c.title, c.instructor, c.learners, c.completionRate, c.revenue]),
                  )}
                </div>
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[600px] text-sm">
                    <caption className="sr-only">Cours publiés, du plus suivi au moins suivi</caption>
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th scope="col" className="py-2 pr-3 font-medium">
                          Cours
                        </th>
                        <th scope="col" className="py-2 pr-3 font-medium">
                          Formateur
                        </th>
                        <th scope="col" className="py-2 pr-3 text-right font-medium">
                          Apprenants
                        </th>
                        <th scope="col" className="py-2 pr-3 text-right font-medium">
                          Complétion
                        </th>
                        <th scope="col" className="py-2 text-right font-medium">
                          Revenus
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {perCourse.map((c) => (
                        <tr key={c.id}>
                          <th scope="row" className="py-3 pr-3 text-left font-medium text-foreground">
                            {c.title}
                          </th>
                          <td className="py-3 pr-3 text-muted-foreground">{c.instructor}</td>
                          <td className="py-3 pr-3 text-right tabular-nums">{formatNumber(c.learners)}</td>
                          <td className="py-3 pr-3 text-right tabular-nums">
                            {c.completionRate}
                            {NBSP}%
                          </td>
                          <td className="py-3 text-right tabular-nums">{formatMoney(c.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          );
        }}
      </QueryState>
    </>
  );
}
