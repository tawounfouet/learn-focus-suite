import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { client, unwrap } from "@/data/http/client";
import { errorMessage } from "@/lib/errors";
import { useLiveAuth } from "@/session/LiveSession";
import { AuthLayout } from "./AuthLayout";

type State = { status: "pending" } | { status: "done" } | { status: "error"; message: string };

/** Ouverte depuis le lien reçu par e-mail : confirme l'adresse, connecté ou non. */
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { me, refresh } = useLiveAuth();
  const [state, setState] = useState<State>(
    token ? { status: "pending" } : { status: "error", message: "Ce lien ne contient pas de jeton." },
  );
  const started = useRef(false);

  useEffect(() => {
    // Un jeton ne sert qu'une fois : ne pas le rejouer (double rendu du mode strict de React).
    if (!token || started.current) return;
    started.current = true;
    unwrap(client.POST("/api/v1/auth/verify-email", { body: { token } }))
      .then(async () => {
        await refresh();
        setState({ status: "done" });
      })
      .catch((error: unknown) => setState({ status: "error", message: errorMessage(error) }));
  }, [token, refresh]);

  const next = me ? "/catalog" : "/login";

  if (state.status === "pending") {
    return (
      <AuthLayout title="Vérification en cours">
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Confirmation de votre adresse e-mail…
        </p>
      </AuthLayout>
    );
  }

  if (state.status === "done") {
    return (
      <AuthLayout title="Adresse e-mail confirmée">
        <div className="space-y-5" role="status">
          <p className="flex gap-2 text-sm text-muted-foreground">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
            Merci ! Vous pouvez maintenant vous inscrire aux cours.
          </p>
          <Button asChild className="w-full">
            <Link to={next}>{me ? "Parcourir le catalogue" : "Se connecter"}</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Lien invalide">
      <div className="space-y-5">
        <p className="flex gap-2 text-sm text-muted-foreground" role="alert">
          <XCircle className="h-5 w-5 shrink-0 text-destructive-strong" aria-hidden="true" />
          {state.message}
        </p>
        <p className="text-sm text-muted-foreground">
          {me
            ? "Vous pouvez demander un nouveau lien depuis le bandeau en haut de l'application."
            : "Connectez-vous : vous pourrez demander un nouveau lien."}
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link to={next}>{me ? "Retour à l'application" : "Se connecter"}</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
