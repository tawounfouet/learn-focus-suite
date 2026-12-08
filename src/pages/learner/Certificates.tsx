import { Link } from "react-router";
import { Award, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/Skeletons";
import { Button } from "@/components/ui/button";
import { useCertificates } from "@/hooks/queries";
import { fullName } from "@/domain/selectors";
import { formatDate, formatHours } from "@/lib/format";

export default function Certificates() {
  const query = useCertificates();
  return (
    <>
      <PageHeader
        title="Mes certificats"
        description="Chaque cours terminé vous donne droit à un certificat vérifiable."
      />
      {query.isPending ? (
        <TableSkeleton rows={3} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.data.length === 0 ? (
        <div className="card-flat">
          <EmptyState
            icon={Award}
            title="Aucun certificat pour l'instant"
            description="Terminez toutes les leçons d'un cours pour obtenir votre premier certificat."
            action={
              <Button asChild>
                <Link to="/my-courses">Voir mes cours</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {query.data.map((c) => (
            <li key={c.certificate.id}>
              <Link
                to={`/certificates/${c.certificate.id}`}
                className="card-elevated flex items-center gap-4 p-5 focus-ring"
              >
                <span
                  className="gradient-primary flex h-14 w-14 shrink-0 items-center justify-center rounded-xl"
                  aria-hidden="true"
                >
                  <Award className="h-7 w-7 text-white" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-foreground">{c.course.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {fullName(c.instructor)} · {formatHours(c.durationMin)}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Obtenu le {formatDate(c.certificate.issuedAt)} · n° {c.certificate.code}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
