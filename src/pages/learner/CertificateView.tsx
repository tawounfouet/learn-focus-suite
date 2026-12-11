import { Link, useParams } from "react-router";
import { Award, Download, Printer, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/PageHeader";
import { QueryState } from "@/components/common/QueryState";
import { useCertificate } from "@/hooks/queries";
import { fullName } from "@/domain/selectors";
import { formatDate, formatHours } from "@/lib/format";
import { isLiveApi } from "@/lib/runtime";
import { certificatePdfUrl } from "@/data/http";

export default function CertificateView() {
  const { certificateId = "" } = useParams();
  const query = useCertificate(certificateId);
  return (
    <QueryState query={query}>
      {({ certificate, course, instructor, learner, durationMin }) => (
        <>
          <div className="print:hidden">
            <PageHeader
              title={`Certificat : ${course.title}`}
              breadcrumbs={[{ label: "Mes certificats", to: "/certificates" }, { label: course.title }]}
              actions={
                isLiveApi ? (
                  <Button asChild>
                    <a href={certificatePdfUrl(certificate.id)} download>
                      <Download aria-hidden="true" />
                      Télécharger le PDF
                    </a>
                  </Button>
                ) : (
                  <Button onClick={() => window.print()}>
                    <Printer aria-hidden="true" />
                    Imprimer ou enregistrer en PDF
                  </Button>
                )
              }
            />
            {certificate.revoked && (
              <p
                role="alert"
                className="mx-auto mb-6 flex max-w-3xl gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive-strong"
              >
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                Ce certificat a été révoqué après le remboursement du cours : il n'est plus valide.
              </p>
            )}
          </div>
          <article
            aria-label="Certificat de réussite"
            className="mx-auto max-w-3xl rounded-2xl border-4 border-double border-primary/40 bg-card p-8 text-center shadow-sm sm:p-12 print:max-w-none print:border-primary print:shadow-none"
          >
            <span
              className="gradient-primary mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
              aria-hidden="true"
            >
              <Award className="h-8 w-8 text-white" />
            </span>
            <p className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-primary">
              Certificat de réussite
            </p>
            <p className="mt-6 text-muted-foreground">LearnHub certifie que</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{fullName(learner)}</p>
            <p className="mt-4 text-muted-foreground">a suivi avec succès l'intégralité du cours</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{course.title}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {formatHours(durationMin)} de formation · dispensée par {fullName(instructor)}
            </p>
            <dl className="mt-10 grid gap-6 border-t border-border pt-6 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Délivré le</dt>
                <dd className="font-medium text-foreground">{formatDate(certificate.issuedAt)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Numéro de certificat</dt>
                <dd className="font-mono font-medium text-foreground">{certificate.code}</dd>
              </div>
            </dl>
            <p className="mt-8 text-xs text-muted-foreground">
              {isLiveApi
                ? "Vérification publique : "
                : "Certificat de démonstration, sans valeur officielle. "}
              <Link
                to={`/verify/${certificate.code}`}
                className="underline underline-offset-2 hover:text-foreground"
              >
                {isLiveApi ? `/verify/${certificate.code}` : "vérifier ce certificat"}
              </Link>
            </p>
          </article>
        </>
      )}
    </QueryState>
  );
}
