import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  Award,
  BookOpen,
  CreditCard,
  FileText,
  Plus,
  Search,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useCatalog, useStudioSearch } from "@/hooks/queries";
import type { SearchKind } from "@/data/api";
import { useDemoSession } from "@/session/DemoSession";
import { NAV_BY_ROLE, SECONDARY_NAV } from "./nav-config";

const HIT_ICONS: Record<SearchKind, LucideIcon> = {
  course: BookOpen,
  lesson: FileText,
  user: UserRound,
  certificate: Award,
  payment: CreditCard,
};
const HIT_LABELS: Record<SearchKind, string> = {
  course: "Cours",
  lesson: "Leçon",
  user: "Personne",
  certificate: "Certificat",
  payment: "Paiement",
};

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
  // Studio : recherche côté serveur (cours, leçons, personnes…), lancée après une courte pause de frappe.
  const studio = role !== "learner";
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);
  const hits = useStudioSearch(term, open && studio);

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
      <CommandInput
        placeholder={
          studio ? "Rechercher un cours, une leçon, une personne…" : "Rechercher une page ou un cours…"
        }
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>Aucun résultat.</CommandEmpty>
        {studio && term.length >= 2 && (hits.data?.length ?? 0) > 0 && (
          <CommandGroup heading="Studio">
            {(hits.data ?? []).map((h) => {
              const Icon = HIT_ICONS[h.kind];
              return (
                <CommandItem
                  key={`${h.kind}-${h.id}`}
                  // Le terme tapé figure dans la valeur : le filtre local garde les résultats du serveur.
                  value={`studio ${h.kind} ${h.id} ${h.title} ${h.subtitle} ${search}`}
                  onSelect={() => go(h.href)}
                >
                  <Icon className="mr-2" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">
                    {h.title}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {HIT_LABELS[h.kind]} · {h.subtitle}
                    </span>
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        {studio && (
          <CommandGroup heading="Créer">
            <CommandItem value="nouveau cours créer" onSelect={() => go("/studio/courses/new")}>
              <Plus className="mr-2" aria-hidden="true" />
              Nouveau cours
            </CommandItem>
          </CommandGroup>
        )}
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
