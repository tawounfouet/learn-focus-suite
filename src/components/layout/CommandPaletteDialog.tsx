import { useState } from "react";
import { useNavigate } from "react-router";
import { BookOpen, Search } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useCatalog } from "@/hooks/queries";
import { useDemoSession } from "@/session/DemoSession";
import { NAV_BY_ROLE, SECONDARY_NAV } from "./nav-config";

// Chargé à la première ouverture de la palette (Ctrl + K) : cmdk ne pèse pas sur le chargement initial.
export default function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const navigate = useNavigate();
  const { role } = useDemoSession();
  const catalog = useCatalog();
  const [search, setSearch] = useState("");

  const go = (to: string) => {
    onOpenChange(false);
    setSearch("");
    navigate(to);
  };

  const pages = [
    ...NAV_BY_ROLE[role],
    ...(role === "learner" ? [] : [{ icon: BookOpen, label: "Catalogue", to: "/catalog" }]),
    ...SECONDARY_NAV,
  ];

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Recherche rapide"
      description="Rechercher une page ou un cours, puis valider avec Entrée"
    >
      <CommandInput placeholder="Rechercher une page ou un cours…" value={search} onValueChange={setSearch} />
      <CommandList>
        <CommandEmpty>Aucun résultat.</CommandEmpty>
        <CommandGroup heading="Pages">
          {pages.map((p) => (
            <CommandItem key={p.to} value={`page ${p.label}`} onSelect={() => go(p.to)}>
              <p.icon className="mr-2" aria-hidden="true" />
              {p.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Cours">
          {(catalog.data ?? []).map((c) => (
            <CommandItem
              key={c.course.id}
              value={`cours ${c.course.title} ${c.course.category} ${c.course.tags.join(" ")}`}
              onSelect={() => go(`/courses/${c.course.id}`)}
            >
              <BookOpen className="mr-2" aria-hidden="true" />
              {c.course.title}
            </CommandItem>
          ))}
        </CommandGroup>
        {search.trim().length > 1 && (
          <CommandGroup heading="Catalogue">
            <CommandItem
              value={`rechercher ${search}`}
              onSelect={() => go(`/catalog?q=${encodeURIComponent(search.trim())}`)}
            >
              <Search className="mr-2" aria-hidden="true" />
              Rechercher « {search.trim()} » dans le catalogue
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
