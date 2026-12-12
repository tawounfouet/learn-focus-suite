import { toast } from "sonner";
import type { BulkOutcome } from "@/data/api";
import { plural } from "@/lib/format";

/** Résumé d'une action groupée : réussites, puis le premier motif d'échec. */
export function bulkToast(out: BulkOutcome, noun: [string, string?], done: string) {
  const first = out.results.find((r) => !r.ok);
  if (out.failed === 0) toast.success(`${plural(out.done, noun[0], noun[1])} ${done}`);
  else
    toast.warning(
      out.done
        ? `${plural(out.done, noun[0], noun[1])} ${done}, ${out.failed} en échec`
        : "Aucun élément modifié",
      { description: first?.message },
    );
}
