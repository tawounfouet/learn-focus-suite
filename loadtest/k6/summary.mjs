// Résumé Markdown d'un `k6 run --summary-export` : `node loadtest/k6/summary.mjs summary.json`.
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? "summary.json";
let data;
try {
  data = JSON.parse(readFileSync(file, "utf8"));
} catch {
  console.log(`Pas de résumé k6 (${file} absent ou illisible) : voir le journal du job.`);
  process.exit(0);
}
const metrics = data.metrics ?? {};
const ms = (value) => (typeof value === "number" ? `${value.toFixed(0)} ms` : "—");

const rows = [
  ["Lecture", "http_req_duration{kind:read}", 300],
  ["Écriture", "http_req_duration{kind:write}", 500],
  ["Connexion (Argon2id)", "http_req_duration{kind:auth}", 1000],
];
console.log("## Test de charge k6\n");
console.log("| Requêtes | Nombre | Médiane | p95 | p99 | Max | Objectif p95 |");
console.log("| --- | --- | --- | --- | --- | --- | --- |");
for (const [label, key, target] of rows) {
  const m = metrics[key];
  if (!m) continue;
  const ok = m["p(95)"] < target ? "✅" : "❌";
  const count = metrics[key.replace("http_req_duration", "http_reqs")]?.count ?? "—";
  console.log(
    `| ${label} | ${count} | ${ms(m.med)} | ${ms(m["p(95)"])} | ${ms(m["p(99)"])} | ${ms(m.max)} | ${ok} < ${target} ms |`,
  );
}
const failed = metrics.http_req_failed;
const reqs = metrics.http_reqs;
if (failed && reqs) {
  console.log(
    `\n${reqs.count} requêtes (${reqs.rate.toFixed(1)}/s), ${(failed.value * 100).toFixed(2)} % en échec (objectif < 1 %).`,
  );
}
