import type { ReactNode } from "react";
// Couleurs des graphiques issues des tokens CSS : elles suivent le thème clair ou sombre.
// Accessibilité : chaque graphique est masqué aux technologies d'assistance (aria-hidden) et doublé
// d'un tableau de données ; la couche clavier de recharts 3 (accessibilityLayer, active par défaut)
// est donc coupée sur chaque graphique, sinon un élément focalisable se trouverait dans une zone masquée.
const token = (name: string) => `hsl(var(--${name}))`;

export const chartTheme = {
  series: [1, 2, 3, 4, 5].map((i) => token(`chart-${i}`)),
  grid: token("border"),
  axis: token("muted-foreground"),
  axisTick: { fill: token("muted-foreground"), fontSize: 12 },
  tooltip: {
    contentStyle: {
      backgroundColor: token("popover"),
      color: token("popover-foreground"),
      border: `1px solid ${token("border")}`,
      borderRadius: 8,
      fontSize: 13,
    },
    labelStyle: { color: token("popover-foreground"), fontWeight: 600 },
    itemStyle: { color: token("popover-foreground") },
    cursor: { fill: token("muted"), opacity: 0.5 },
  },
};

/**
 * Formateur d'infobulle (recharts 3) : la valeur reçue peut être absente ou non numérique, elle
 * est ramenée à un nombre avant mise en forme. Renvoie [valeur affichée, libellé de la série].
 */
export function tooltipFormatter(format: (value: number) => ReactNode, label: string) {
  return (value: unknown): [ReactNode, string] => [
    format(typeof value === "number" ? value : Number(value ?? 0)),
    label,
  ];
}
