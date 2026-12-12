import { useMemo, useState } from "react";
import { useSearchText } from "@/hooks/use-search-text";
import { Link } from "react-router";
import { toast } from "sonner";
import { CreditCard, RotateCcw, Search } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/Skeletons";
import { Pill } from "@/components/common/Badges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAdminPayments, useRefundPayment } from "@/hooks/queries";
import type { AdminPaymentRow } from "@/data/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatMoney, normalizeText } from "@/lib/format";

function buyer(row: AdminPaymentRow): string {
  return `${row.user.firstName} ${row.user.lastName}`.trim();
}

/** Paiements des cours (admin) : consultation et remboursement (R3). */
export default function AdminPayments() {
  const query = useAdminPayments();
  const refund = useRefundPayment();
  const [q, setQ] = useSearchText();
  const [target, setTarget] = useState<AdminPaymentRow | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  const rows = useMemo(() => {
    const all = query.data ?? [];
    const needle = normalizeText(q.trim());
    return needle
      ? all.filter((r) =>
          [buyer(r), r.user.email, r.course.title].some((t) => normalizeText(t).includes(needle)),
        )
      : all;
  }, [query.data, q]);
  const paid = rows.filter((r) => r.status === "paid");
  const refunded = rows.filter((r) => r.status === "refunded");

  const closeDialog = () => {
    setTarget(null);
    setReason("");
    setReasonError(null);
  };

  const submit = (row: AdminPaymentRow) =>
    refund.mutate(
      { paymentId: row.id, reason: reason.trim() },
      {
        onSuccess: (result) => {
          toast.success(result.status === "refunded" ? "Paiement remboursé" : "Remboursement demandé", {
            description:
              result.status === "refunded"
                ? `${buyer(row)} n'a plus accès à « ${row.course.title} ».`
                : "L'accès sera retiré dès la confirmation de Stripe.",
          });
          closeDialog();
        },
        onError: (e) => toast.error("Remboursement impossible", { description: errorMessage(e) }),
      },
    );

  const list = (items: AdminPaymentRow[], empty: string) =>
    items.length === 0 ? (
      <div className="card-flat">
        <EmptyState icon={CreditCard} title={empty} />
      </div>
    ) : (
      <ul className="space-y-3">
        {items.map((row) => (
          <li key={row.id} className="card-flat flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-foreground">
                <Link to={`/courses/${row.course.id}`} className="underline-offset-2 hover:underline">
                  {row.course.title}
                </Link>
              </p>
              <p className="text-sm text-muted-foreground">
                {buyer(row)} · <span className="break-all">{row.user.email}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Payé le {formatDate(row.paidAt)}
                {row.country ? ` · ${row.country}` : ""}
                {row.refundedAt ? ` · remboursé le ${formatDate(row.refundedAt)}` : ""}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-semibold text-foreground">{formatMoney(row.amountEur)} TTC</p>
              <p className="text-xs text-muted-foreground">dont TVA {formatMoney(row.taxEur)}</p>
            </div>
            <div className="flex items-center gap-2 sm:w-44 sm:justify-end">
              {row.status === "refunded" ? (
                <Pill tone="neutral">Remboursé</Pill>
              ) : row.refundRequestedAt ? (
                <Pill tone="warning">Remboursement en cours</Pill>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setTarget(row)}>
                  <RotateCcw aria-hidden="true" />
                  Rembourser
                  <span className="sr-only">
                    {" "}
                    l'achat de {buyer(row)} ({row.course.title})
                  </span>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <PageHeader
        title="Paiements"
        description="Achats des cours payants. Un remboursement retire l'accès au cours, révoque le certificat et masque l'avis."
      />
      <div className="relative mb-6 md:w-80">
        <label htmlFor="payments-search" className="sr-only">
          Rechercher un paiement
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id="payments-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Apprenant, e-mail ou cours…"
          className="pl-9"
        />
      </div>
      {query.isPending ? (
        <TableSkeleton rows={4} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Tabs defaultValue="paid">
          <TabsList>
            <TabsTrigger value="paid">Payés ({paid.length})</TabsTrigger>
            <TabsTrigger value="refunded">Remboursés ({refunded.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="paid" className="mt-6">
            {list(paid, "Aucun paiement")}
          </TabsContent>
          <TabsContent value="refunded" className="mt-6">
            {list(refunded, "Aucun remboursement")}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={target !== null} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rembourser {target ? buyer(target) : ""}</DialogTitle>
            <DialogDescription>
              {target ? `${formatMoney(target.amountEur)} TTC pour « ${target.course.title} ». ` : ""}
              L'apprenant perd l'accès au cours ; son certificat est révoqué et son avis masqué.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (reason.trim().length < 5) {
                setReasonError("Le motif doit compter au moins 5 caractères.");
                return;
              }
              if (target) submit(target);
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="refund-reason">Motif du remboursement</Label>
              <Textarea
                id="refund-reason"
                rows={3}
                className="mt-1.5"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonError(null);
                }}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? "refund-reason-error" : undefined}
                placeholder="Ex. : demande de l'apprenant, achat en double."
              />
              {reasonError && (
                <p id="refund-reason-error" className="mt-1 text-sm text-destructive-strong">
                  {reasonError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialog}>
                Annuler
              </Button>
              <Button type="submit" variant="destructive" disabled={refund.isPending}>
                Rembourser
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
