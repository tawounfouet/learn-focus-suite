import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router";
import { Logo } from "@/components/layout/Logo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDocumentTitle } from "@/hooks/use-document-title";

/** Mise en page des écrans d'authentification : carte centrée, sans la barre latérale. */
export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useDocumentTitle(title);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/login" className="mb-8 rounded-lg focus-ring" aria-label="LearnHub">
        <Logo />
      </Link>
      <main className="card-flat w-full max-w-md p-6 sm:p-8">
        <h1 className="text-xl font-semibold text-foreground">{title}</h1>
        {description && <div className="mt-1.5 text-sm text-muted-foreground">{description}</div>}
        <div className="mt-6">{children}</div>
      </main>
      {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
    </div>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
}

/** Champ de formulaire accessible : libellé, aide et message d'erreur reliés au champ. */
export const AuthField = forwardRef<HTMLInputElement, FieldProps>(function AuthField(
  { id, label, error, hint, ...props },
  ref,
) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        ref={ref}
        className="mt-1.5"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy || undefined}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-destructive-strong">
          {error}
        </p>
      )}
    </div>
  );
});

/** Message d'erreur général d'un formulaire (annoncé par les lecteurs d'écran). */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive-strong">
      {message}
    </p>
  );
}

export const PASSWORD_HINT =
  "12 caractères minimum. Une courte phrase est plus sûre et plus facile à retenir.";
