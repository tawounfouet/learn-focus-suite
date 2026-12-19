import { useState, type ReactNode } from "react";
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
import { chartTheme, tooltipFormatter } from "@/lib/chart-theme";
import { downloadCsv } from "@/lib/csv";
import {
  formatMoney,
  formatMoneyCompact,
  formatMonthShort,
  formatMonthYear,
  formatNumber,
  NBSP,
} from "@/lib/format";
import type { MoneyBreakdown } from "@/domain/selectors";
import type { InstructorPayout } from "@/data/api";

const PERIODS = { 3: "3 derniers mois", 6: "6 derniers mois", 12: "12 derniers mois" } as const;
type Months = keyof typeof PERIODS;

export default function Reports() {
  const [months, setMonths] = useState<Months>(6);
  const query = useAdminReports(months);
  return (
    <>
      <PageHeader
        title="Rapports"
        description="Inscriptions, complétion, revenus et base du reversement aux formateurs."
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
        {({ monthly, perCourse, totals, perInstructor }) => {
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
                  title="Revenus nets (HT)"
                  subtitle={`${PERIODS[months]} · ventes moins remboursements`}
                  summary={`Revenus nets hors taxes par mois : ${series.map((s) => `${s.month} ${formatMoney(s.revenus)}`).join(", ")}.`}
                  table={{
                    headers: ["Mois", "Revenus nets (HT)"],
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
                        tickFormatter={(v: number) => formatMoneyCompact(v)}
                        width={70}
                      />
                      <Tooltip
                        {...chartTheme.tooltip}
                        formatter={tooltipFormatter(formatMoney, "Revenus nets (HT)")}
                      />
                      <Bar dataKey="revenus" fill={chartTheme.series[2]} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>

              <MoneyTable
                monthly={monthly.map((m) => ({ key: m.key, label: formatMonthYear(m.date), ...m.money }))}
                totals={totals}
                months={months}
                csvButton={csvButton}
              />

              <Payouts
                months={monthly.map((m) => ({ key: m.key, label: formatMonthYear(m.date) }))}
                perInstructor={perInstructor}
                csvButton={csvButton}
              />

              <section aria-labelledby="per-course-report" className="card-flat p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 id="per-course-report" className="font-semibold text-foreground">
                    Cours publiés (toutes périodes)
                  </h2>
                  {csvButton(
                    "cours-publies.csv",
                    ["Cours", "Formateur", "Apprenants", "Complétion (%)", "Revenus HT (€)"],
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
                          Revenus HT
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

type CsvButton = (filename: string, headers: string[], rows: (string | number)[][]) => ReactNode;

const MONEY_HEADERS = ["Ventes", "Brut TTC", "TVA", "Remboursements TTC", "Net HT"];
const MONEY_CSV_HEADERS = [
  "Ventes",
  "Brut TTC (€)",
  "TVA (€)",
  "Remboursements",
  "Remboursé TTC (€)",
  "Net HT (€)",
];
const ZERO: MoneyBreakdown = { sales: 0, gross: 0, tax: 0, refunds: 0, refundsAmount: 0, net: 0 };
const cents = (n: number) => Math.round(n * 100) / 100;

function sumMoney(items: MoneyBreakdown[]): MoneyBreakdown {
  return items.reduce(
    (t, m) => ({
      sales: t.sales + m.sales,
      gross: cents(t.gross + m.gross),
      tax: cents(t.tax + m.tax),
      refunds: t.refunds + m.refunds,
      refundsAmount: cents(t.refundsAmount + m.refundsAmount),
      net: cents(t.net + m.net),
    }),
    ZERO,
  );
}

function moneyCells(m: MoneyBreakdown) {
  return [
    formatNumber(m.sales),
    formatMoney(m.gross),
    formatMoney(m.tax),
    m.refunds ? `${formatMoney(m.refundsAmount)} (${m.refunds})` : formatMoney(0),
    formatMoney(m.net),
  ];
}

function moneyCsv(m: MoneyBreakdown) {
  return [m.sales, m.gross, m.tax, m.refunds, m.refundsAmount, m.net];
}

function MoneyHead({ first }: { first: string }) {
  return (
    <thead>
      <tr className="border-b border-border text-left text-muted-foreground">
        <th scope="col" className="py-2 pr-3 font-medium">
          {first}
        </th>
        {MONEY_HEADERS.map((h) => (
          <th key={h} scope="col" className="py-2 pl-3 text-right font-medium">
            {h}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function MoneyRow({
  head,
  money,
  strong = false,
}: {
  head: ReactNode;
  money: MoneyBreakdown;
  strong?: boolean;
}) {
  return (
    <tr className={strong ? "font-semibold" : undefined}>
      <th scope="row" className="py-3 pr-3 text-left font-medium text-foreground">
        {head}
      </th>
      {moneyCells(money).map((cell, i) => (
        <td key={MONEY_HEADERS[i]} className="py-3 pl-3 text-right tabular-nums">
          {cell}
        </td>
      ))}
    </tr>
  );
}

/** Détail des montants par mois : brut TTC, TVA, remboursements et net hors taxes. */
function MoneyTable({
  monthly,
  totals,
  months,
  csvButton,
}: {
  monthly: (MoneyBreakdown & { key: string; label: string })[];
  totals: MoneyBreakdown;
  months: number;
  csvButton: CsvButton;
}) {
  return (
    <section aria-labelledby="money-report" className="card-flat p-5 sm:p-6">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 id="money-report" className="font-semibold text-foreground">
          Détail des montants
        </h2>
        {csvButton(
          `montants-${months}-mois.csv`,
          ["Mois", ...MONEY_CSV_HEADERS],
          [...monthly.map((m) => [m.key, ...moneyCsv(m)]), ["Total", ...moneyCsv(totals)]],
        )}
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Une vente compte au mois de l'encaissement, un remboursement au mois où il a lieu. Net HT : hors taxes
        encaissé moins hors taxes remboursé.
      </p>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Montants par mois sur la période</caption>
          <MoneyHead first="Mois" />
          <tbody className="divide-y divide-border">
            {monthly.map((m) => (
              <MoneyRow key={m.key} head={m.label} money={m} />
            ))}
          </tbody>
          <tfoot className="border-t-2 border-border">
            <MoneyRow head="Total" money={totals} strong />
          </tfoot>
        </table>
      </div>
    </section>
  );
}

/** Mois clos le plus récent de la période : celui du prochain virement. */
function lastClosedMonth(keys: string[]): string {
  const now = new Date();
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const key = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
  return keys.includes(key) ? key : (keys.at(-1) ?? "all");
}

/** Base du reversement mensuel : revenu net hors taxes des cours de chaque formateur. */
function Payouts({
  months,
  perInstructor,
  csvButton,
}: {
  months: { key: string; label: string }[];
  perInstructor: InstructorPayout[];
  csvButton: CsvButton;
}) {
  const keys = months.map((m) => m.key);
  const [selected, setSelected] = useState(() => lastClosedMonth(keys));
  const month = keys.includes(selected) || selected === "all" ? selected : lastClosedMonth(keys);
  const index = keys.indexOf(month);
  const label = month === "all" ? "toute la période" : (months[index]?.label ?? "");
  const rows = perInstructor
    .map((p) => ({ ...p, money: (month === "all" ? p.total : p.monthly[index]) ?? ZERO }))
    .filter((p) => p.money.sales > 0 || p.money.refunds > 0)
    .sort((a, b) => b.money.net - a.money.net || a.name.localeCompare(b.name));
  const total = sumMoney(rows.map((p) => p.money));
  return (
    <section aria-labelledby="payouts-report" className="card-flat p-5 sm:p-6">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h2 id="payouts-report" className="font-semibold text-foreground">
          Base du reversement aux formateurs
        </h2>
        <div className="flex items-center gap-2">
          <Select value={month} onValueChange={setSelected}>
            <SelectTrigger className="w-48" aria-label="Mois du reversement">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...months].reverse().map((m) => (
                <SelectItem key={m.key} value={m.key}>
                  {m.label}
                </SelectItem>
              ))}
              <SelectItem value="all">Toute la période</SelectItem>
            </SelectContent>
          </Select>
          {csvButton(
            `reversements-${month}.csv`,
            ["Formateur", "E-mail", ...MONEY_CSV_HEADERS],
            rows.map((p) => [p.name, p.email, ...moneyCsv(p.money)]),
          )}
        </div>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Net hors taxes des ventes de leurs cours, remboursements déduits, pour {label}. Le montant du virement
        se calcule selon le contrat de chaque formateur.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune vente ni remboursement pour {label}.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Base du reversement par formateur, {label}</caption>
            <MoneyHead first="Formateur" />
            <tbody className="divide-y divide-border">
              {rows.map((p) => (
                <MoneyRow
                  key={p.id}
                  head={
                    <>
                      {p.name}
                      <span className="block text-xs font-normal text-muted-foreground">{p.email}</span>
                    </>
                  }
                  money={p.money}
                />
              ))}
            </tbody>
            <tfoot className="border-t-2 border-border">
              <MoneyRow head="Total" money={total} strong />
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
