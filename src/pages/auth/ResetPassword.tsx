import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { client, unwrap } from "@/data/http/client";
import { useLiveAuth } from "@/session/LiveSession";
import { AuthField, AuthLayout, FormError, PASSWORD_HINT } from "./AuthLayout";
import { applyApiError } from "./forms";

const schema = z
  .object({
    password: z.string().min(12, "12 caractères minimum.").max(128, "128 caractères maximum."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Les deux mots de passe diffèrent.",
  });
type Values = z.infer<typeof schema>;

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { refresh } = useLiveAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    try {
      await unwrap(client.POST("/api/v1/auth/password/reset", { body: { token, password } }));
      await refresh(); // toutes les sessions ont été fermées
      toast.success("Mot de passe modifié. Connectez-vous avec le nouveau.");
      navigate("/login", { replace: true });
    } catch (error) {
      setFormError(applyApiError(error, setError, ["password"]));
    }
  });

  const footer = (
    <Link to="/forgot-password" className="font-medium text-primary hover:underline">
      Demander un nouveau lien
    </Link>
  );

  if (!token) {
    return (
      <AuthLayout title="Lien incomplet" footer={footer}>
        <p className="text-sm text-muted-foreground">
          Ce lien ne contient pas de jeton. Ouvrez le lien reçu par e-mail, ou demandez-en un nouveau.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Nouveau mot de passe"
      description="Toutes vos sessions seront fermées : vous vous reconnecterez avec ce mot de passe."
      footer={footer}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormError message={formError} />
        <AuthField
          id="password"
          label="Nouveau mot de passe"
          type="password"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          error={errors.password?.message}
          {...register("password")}
        />
        <AuthField
          id="confirm"
          label="Confirmez le mot de passe"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register("confirm")}
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          Enregistrer
        </Button>
      </form>
    </AuthLayout>
  );
}
