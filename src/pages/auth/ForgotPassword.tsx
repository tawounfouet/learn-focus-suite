import { useState } from "react";
import { Link } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { client, unwrap } from "@/data/http/client";
import { errorMessage } from "@/lib/errors";
import { AuthField, AuthLayout, FormError } from "./AuthLayout";

const schema = z.object({ email: z.string().trim().email("Adresse e-mail invalide.") });
type Values = z.infer<typeof schema>;

export default function ForgotPassword() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await unwrap(client.POST("/api/v1/auth/password/forgot", { body: { email } }));
      setSentTo(email);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  });

  const footer = (
    <Link to="/login" className="font-medium text-primary hover:underline">
      Retour à la connexion
    </Link>
  );

  if (sentTo) {
    return (
      <AuthLayout title="Vérifiez votre boîte de réception" footer={footer}>
        <div className="flex gap-3 text-sm text-muted-foreground" role="status">
          <MailCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <p>
            Si un compte existe pour <strong className="text-foreground">{sentTo}</strong>, vous allez
            recevoir un lien pour choisir un nouveau mot de passe. Il est valable 1 heure.
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Mot de passe oublié"
      description="Indiquez votre adresse e-mail : nous vous enverrons un lien pour en choisir un nouveau."
      footer={footer}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormError message={formError} />
        <AuthField
          id="email"
          label="Adresse e-mail"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          Envoyer le lien
        </Button>
      </form>
    </AuthLayout>
  );
}
