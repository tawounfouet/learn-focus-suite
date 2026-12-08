import { Link } from "react-router";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/EmptyState";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { useDemoSession, ROLE_HOME } from "@/session/DemoSession";

export function NotFoundContent({
  message = "Cette page n'existe pas ou a été déplacée.",
}: {
  message?: string;
}) {
  const { role } = useDemoSession();
  useDocumentTitle("Page introuvable");
  return (
    <EmptyState
      icon={Compass}
      titleAs="h1"
      title="Page introuvable"
      description={message}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link to={ROLE_HOME[role]}>Retour à l'accueil</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/catalog">Parcourir le catalogue</Link>
          </Button>
        </div>
      }
    />
  );
}

export default function NotFound() {
  return <NotFoundContent />;
}
