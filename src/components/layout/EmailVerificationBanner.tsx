import { useState } from "react";
import { toast } from "sonner";
import { MailWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { client, unwrap } from "@/data/http/client";
import { errorMessage } from "@/lib/errors";
import { useLiveAuth } from "@/session/LiveSession";

/** API réelle : rappelle de confirmer l'adresse e-mail (exigé pour s'inscrire aux cours). */
export function EmailVerificationBanner() {
  const { me } = useLiveAuth();
  const [pending, setPending] = useState(false);
  if (!me || me.emailVerified) return null;

  const resend = async () => {
    setPending(true);
    try {
      await unwrap(client.POST("/api/v1/auth/verify-email/resend"));
      toast.success(`Un nouveau lien a été envoyé à ${me.email}.`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      role="status"
      className="flex flex-col gap-2 border-b border-border bg-warning/10 px-4 py-2 text-sm sm:flex-row sm:items-center print:hidden"
    >
      <p className="flex flex-1 items-start gap-2 sm:items-center">
        <MailWarning className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" aria-hidden="true" />
        <span>
          <strong className="font-semibold">Confirmez votre adresse e-mail</strong> : ouvrez le lien envoyé à{" "}
          {me.email} pour pouvoir vous inscrire aux cours.
        </span>
      </p>
      <Button
        size="sm"
        variant="outline"
        onClick={resend}
        disabled={pending}
        className="self-start sm:self-auto"
      >
        Renvoyer l'e-mail
      </Button>
    </div>
  );
}
