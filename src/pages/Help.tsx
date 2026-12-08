import { Link } from "react-router";
import { BookOpen, Keyboard, LifeBuoy } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/PageHeader";

const FAQ = [
  {
    q: "Comment m'inscrire à un cours ?",
    a: "Ouvrez la fiche du cours depuis le catalogue, puis cliquez sur « S'inscrire ». Les cours gratuits sont accessibles immédiatement ; pour les cours payants, la démo simule le paiement.",
  },
  {
    q: "Comment ma progression est-elle calculée ?",
    a: "Elle correspond au pourcentage de leçons terminées dans le cours. Une vidéo, une lecture ou un exercice se valide avec « Marquer comme terminée » ; un quiz se valide avec au moins 70 % de bonnes réponses.",
  },
  {
    q: "Quand vais-je recevoir mon certificat ?",
    a: "Dès que toutes les leçons du cours sont terminées. Il apparaît dans « Mes certificats » et peut être imprimé ou enregistré en PDF.",
  },
  {
    q: "Comment publier un cours en tant que formateur ?",
    a: "Créez le cours depuis « Mes cours », ajoutez au moins un module et une leçon, puis choisissez « Soumettre pour révision ». Un administrateur le valide ou le refuse avec un motif.",
  },
  {
    q: "Mes données sont-elles conservées ?",
    a: "Dans cette démonstration, toutes les données sont enregistrées uniquement dans votre navigateur. Vous pouvez les réinitialiser à tout moment depuis les paramètres.",
  },
  {
    q: "Comment changer de vue (apprenant, formateur, administrateur) ?",
    a: "Utilisez le sélecteur « Démo : changer de vue » dans la barre latérale ou le menu de votre compte, en haut à droite.",
  },
];

const SHORTCUTS = [
  ["Ctrl + K (⌘ + K sur Mac)", "Recherche rapide de pages et de cours"],
  ["Ctrl + B (⌘ + B sur Mac)", "Replier ou déplier la barre latérale"],
  ["← / →", "Leçon précédente ou suivante (dans le lecteur)"],
  ["M", "Marquer la leçon comme terminée (dans le lecteur)"],
];

export default function Help() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Centre d'aide"
        description="Réponses aux questions fréquentes et astuces d'utilisation."
      />
      <section aria-labelledby="faq-title" className="card-flat p-5 sm:p-6">
        <h2 id="faq-title" className="mb-2 flex items-center gap-2 font-semibold text-foreground">
          <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
          Questions fréquentes
        </h2>
        <Accordion type="single" collapsible>
          {FAQ.map((item, i) => (
            <AccordionItem key={item.q} value={`q${i}`}>
              <AccordionTrigger className="text-left">{item.q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{item.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <section aria-labelledby="shortcuts-title" className="card-flat mt-6 p-5 sm:p-6">
        <h2 id="shortcuts-title" className="mb-4 flex items-center gap-2 font-semibold text-foreground">
          <Keyboard className="h-5 w-5 text-primary" aria-hidden="true" />
          Raccourcis clavier
        </h2>
        <dl className="divide-y divide-border">
          {SHORTCUTS.map(([keys, desc]) => (
            <div key={keys} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-6">
              <dt className="font-mono text-sm font-medium text-foreground sm:w-56">{keys}</dt>
              <dd className="text-sm text-muted-foreground">{desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="contact-title"
        className="card-flat mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6"
      >
        <LifeBuoy className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
        <div className="flex-1">
          <h2 id="contact-title" className="font-semibold text-foreground">
            Besoin d'aide supplémentaire ?
          </h2>
          <p className="text-sm text-muted-foreground">
            Le support n'est pas disponible dans la démo. Les paramètres permettent de repartir de zéro à tout
            moment.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/settings#donnees">Paramètres de la démo</Link>
        </Button>
      </section>
    </div>
  );
}
