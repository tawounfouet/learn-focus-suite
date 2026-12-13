import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { CheckCircle2, Loader2, ShieldAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCertificateVerification } from "@/hooks/queries";
import { NotFoundError } from "@/data/api";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { AuthLayout } from "@/pages/auth/AuthLayout";

/** Vérification publique d'un certificat (`/verify/:code`), sans compte : nom, cours, date. */
export default function VerifyCertificate() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const [other, setOther] = useState("");
  const check = useCertificateVerification(code);
  const notFound = check.error instanceof NotFoundError;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = other.trim().toUpperCase();
    if (value) navigate(`/verify/${encodeURIComponent(value)}`);
  };

  return (
    <AuthLayout title="Vérification d'un certificat" description={<span className="font-mono">{code}</span>}>
      <div className="space-y-6">
        {check.isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Vérification en cours…
          </p>
        ) : check.isError ? (
          <p className="flex gap-2 text-sm text-destructive-strong" role="alert">
            <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {notFound ? "Aucun certificat ne correspond à ce code." : errorMessage(check.error)}
          </p>
        ) : (
          <div role="status" className="space-y-4">
            {check.data.valid ? (
              <p className="flex gap-2 font-medium text-success-strong">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                Certificat authentique et valide
              </p>
            ) : (
              <p className="flex gap-2 font-medium text-destructive-strong">
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                Certificat révoqué : il n'est plus valide
              </p>
            )}
            <dl className="grid gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Titulaire</dt>
                <dd className="font-medium text-foreground">{check.data.holderName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Cours</dt>
                <dd className="font-medium text-foreground">{check.data.courseTitle}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Délivré le</dt>
                <dd className="font-medium text-foreground">{formatDate(check.data.issuedAt)}</dd>
              </div>
            </dl>
          </div>
        )}

        <form onSubmit={submit} className="space-y-2 border-t border-border pt-5">
          <Label htmlFor="other-code">Vérifier un autre certificat</Label>
          <div className="flex gap-2">
            <Input
              id="other-code"
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder="LH-2026-00001-7KQ3XM"
              className="font-mono"
              autoComplete="off"
            />
            <Button type="submit" variant="outline">
              Vérifier
            </Button>
          </div>
        </form>
      </div>
    </AuthLayout>
  );
}
