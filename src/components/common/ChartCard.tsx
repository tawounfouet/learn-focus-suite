import { useId, useState, type ReactNode } from "react";
import { Table2, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  subtitle?: string;
  /** Résumé textuel du graphique, lu par les lecteurs d'écran. */
  summary: string;
  /** Tableau de données équivalent, affichable à la place du graphique. */
  table: { headers: string[]; rows: (string | number)[][] };
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Carte de graphique accessible : titre, résumé et alternative tabulaire. */
export function ChartCard({ title, subtitle, summary, table, action, className, children }: Props) {
  const [showTable, setShowTable] = useState(false);
  const id = useId();
  return (
    <figure className={cn("card-flat min-w-0 p-5 sm:p-6", className)} aria-labelledby={`${id}-title`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-semibold text-foreground">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            aria-pressed={showTable}
            aria-label={showTable ? "Afficher le graphique" : "Afficher les données sous forme de tableau"}
            onClick={() => setShowTable((v) => !v)}
          >
            {showTable ? <BarChart3 aria-hidden="true" /> : <Table2 aria-hidden="true" />}
          </Button>
        </div>
      </div>
      {showTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                {table.headers.map((h) => (
                  <th key={h} scope="col" className="py-2 pr-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  {row.map((cell, j) => (
                    <td key={j} className="py-2 pr-4 tabular-nums">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div aria-hidden="true">{children}</div>
      )}
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
