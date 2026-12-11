import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { client, unwrap } from "@/data/http/client";
import { errorMessage } from "@/lib/errors";
import { useLiveAuth } from "@/session/LiveSession";

/** Suppression réelle du compte (API) : confirmation par mot de passe, puis anonymisation. */
export function DeleteAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { signOut } = useLiveAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const close = (next: boolean) => {
    if (!next) {
      setPassword("");
      setError(null);
    }
    onOpenChange(next);
  };

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      await unwrap(client.DELETE("/api/v1/me", { body: { password } }));
      await signOut().catch(() => undefined);
      toast.success("Votre compte a été supprimé.");
      navigate("/login", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Supprimer votre compte ?</DialogTitle>
          <DialogDescription>
            Vos informations personnelles seront effacées et vous serez déconnecté. Cette action est
            irréversible.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
        >
          <Label htmlFor="delete-password">Confirmez avec votre mot de passe</Label>
          <Input
            id="delete-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "delete-password-error" : undefined}
          />
          {error && (
            <p id="delete-password-error" role="alert" className="text-sm text-destructive-strong">
              {error}
            </p>
          )}
          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="destructive" disabled={!password || pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Supprimer définitivement
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
