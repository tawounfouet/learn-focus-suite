// Couleurs des graphiques issues des tokens CSS : elles suivent le thème clair ou sombre.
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
