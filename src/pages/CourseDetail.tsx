import { useEffect, useId, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { BookOpen, CheckCircle2, Clock, Eye, Lock, PlayCircle, Share2, Star, Users } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/common/PageHeader";
import { QueryState } from "@/components/common/QueryState";
import { CourseCover } from "@/components/common/CourseCover";
import { CourseStatusBadge, LevelBadge, Pill } from "@/components/common/Badges";
import { ProgressBar } from "@/components/common/ProgressBar";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useCourse, useEnroll, useStartCheckout } from "@/hooks/queries";
import { isLiveApi } from "@/lib/runtime";
import { CourseReviews } from "./CourseReviews";
import { useDemoSession } from "@/session/DemoSession";
import type { CourseDetail as CourseDetailData } from "@/data/api";
import { LESSON_ICONS } from "@/components/common/lesson-icons";
import { LESSON_TYPE_LABELS } from "@/domain/labels";
import { fullName } from "@/domain/selectors";
import { errorMessage } from "@/lib/errors";
import { formatDuration, formatHours, formatNumber, formatPrice, isFree, NBSP, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function CourseDetail() {
  const { courseId = "" } = useParams();
  const query = useCourse(courseId);
  return (
    <QueryState query={query}>
      {(data) => <CourseDetailView data={data} refetch={() => void query.refetch()} />}
    </QueryState>
  );
}

const CONFIRM_POLL_MS = 2000;
const CONFIRM_POLL_MAX = 30;

function CourseDetailView({ data, refetch }: { data: CourseDetailData; refetch: () => void }) {
  const { course, instructor, enrollment } = data;
  const { role, userId } = useDemoSession();
  const enroll = useEnroll();
  const checkout = useStartCheckout();
  const [payOpen, setPayOpen] = useState(false);
  const [waiver, setWaiver] = useState(false);
  const [waiverError, setWaiverError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const waiverId = useId();
  const [params, setParams] = useSearchParams();
  const returnState = params.get("checkout");
  const [confirmTimedOut, setConfirmTimedOut] = useState(false);
  const announced = useRef<string | null>(null);
  const [bioOpen, setBioOpen] = useState(false);
  const enrolled = Boolean(enrollment);
  const done = Boolean(enrollment?.completedAt);
  const isOwner = course.instructorId === userId;
  const nextModuleId =
    data.modules.find((m) => m.lessonIds.includes(data.nextLessonId ?? ""))?.id ?? data.modules[0]?.id;
  const resumeHref = data.nextLessonId ? `/courses/${course.id}/learn/${data.nextLessonId}` : undefined;

  const doEnroll = () =>
    enroll.mutate(course.id, {
      onSuccess: () => {
        setPayOpen(false);
        toast.success("Inscription confirmée", { description: `Vous pouvez commencer « ${course.title} ».` });
      },
      onError: (e) => toast.error("Inscription impossible", { description: errorMessage(e) }),
    });

  // Retour de Stripe Checkout : l'inscription arrive par le webhook, quelques secondes plus tard.
  const awaitingConfirmation = returnState === "success" && !enrollment && !confirmTimedOut;
  useEffect(() => {
    if (returnState === "cancelled" && announced.current !== "cancelled") {
      announced.current = "cancelled";
      toast.info("Paiement annulé", { description: "Aucun montant n'a été prélevé." });
      setParams({}, { replace: true });
    }
    if (returnState === "success" && enrollment && announced.current !== "success") {
      announced.current = "success";
      toast.success("Paiement confirmé", { description: `Vous pouvez commencer « ${course.title} ».` });
      setParams({}, { replace: true });
    }
  }, [returnState, enrollment, course.title, setParams]);
  useEffect(() => {
    if (!awaitingConfirmation) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      if (tries > CONFIRM_POLL_MAX) {
        window.clearInterval(timer);
        setConfirmTimedOut(true);
        return;
      }
      refetch();
    }, CONFIRM_POLL_MS);
    return () => window.clearInterval(timer);
  }, [awaitingConfirmation, refetch]);

  const closePay = (open: boolean) => {
    if (redirecting) return;
    setPayOpen(open);
    if (!open) {
      setWaiver(false);
      setWaiverError(null);
    }
  };

  const doCheckout = () => {
    if (!waiver) {
      setWaiverError("Cochez cette case pour accéder au cours dès le paiement.");
      return;
    }
    checkout.mutate(
      { courseId: course.id, withdrawalWaiver: true },
      {
        onSuccess: (result) => {
          if (result.redirectUrl) {
            setRedirecting(true);
            window.location.assign(result.redirectUrl);
            return;
          }
          closePay(false);
          toast.success("Inscription confirmée", {
            description: `Vous pouvez commencer « ${course.title} ».`,
          });
        },
        onError: (e) => toast.error("Paiement impossible", { description: errorMessage(e) }),
      },
    );
  };

  const share = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Lien copié dans le presse-papiers");
    } catch {
      toast.info("Copiez ce lien pour le partager", { description: url });
    }
  };

  const ctaLabel = done
    ? "Revoir le cours"
    : data.completed > 0
      ? "Reprendre le cours"
      : "Commencer le cours";

  return (
    <>
      <PageHeader
        title={course.title}
        description={course.subtitle}
        breadcrumbs={[{ label: "Catalogue", to: "/catalog" }, { label: course.title }]}
      />

      {course.status !== "published" && (
        <div
          role="note"
          className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm"
        >
          <Eye className="h-4 w-4 text-warning-strong" aria-hidden="true" />
          <span className="flex-1 text-foreground">
            Aperçu : ce cours n'est pas visible dans le catalogue.
          </span>
          <CourseStatusBadge status={course.status} />
          {isOwner && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/instructor/courses/${course.id}/edit`}>Modifier</Link>
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section aria-label="Présentation du cours" className="card-flat p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Pill tone="primary">{course.category}</Pill>
              <LevelBadge level={course.level} />
            </div>
            <p className="text-foreground">{course.description}</p>

            <button
              type="button"
              onClick={() => setBioOpen(true)}
              className="mt-5 flex items-center gap-3 rounded-lg p-1 text-left hover:bg-secondary focus-ring"
            >
              <UserAvatar user={instructor} size="lg" />
              <span>
                <span className="block font-medium text-foreground">{fullName(instructor)}</span>
                <span className="block text-sm text-primary">Voir la présentation du formateur</span>
              </span>
            </button>

            <dl className="mt-6 grid grid-cols-2 gap-4 rounded-lg bg-secondary/60 p-4 md:grid-cols-4">
              {[
                { icon: Clock, label: "Durée", value: formatHours(data.durationMin) },
                { icon: BookOpen, label: "Leçons", value: formatNumber(data.lessonCount) },
                { icon: Users, label: "Apprenants", value: formatNumber(data.learnerCount) },
                {
                  icon: Star,
                  label: "Note",
                  value: course.reviewCount
                    ? `${course.rating.toLocaleString("fr-FR")}${NBSP}/${NBSP}5 (${formatNumber(course.reviewCount)})`
                    : "Pas encore d'avis",
                },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="text-center">
                  <dt className="mb-1 flex items-center justify-center gap-1 text-sm text-muted-foreground">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </dt>
                  <dd className="font-semibold text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="curriculum-title" className="card-flat p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="curriculum-title" className="text-lg font-semibold text-foreground">
                Programme du cours
              </h2>
              <p className="text-sm text-muted-foreground">
                {plural(data.modules.length, "module")} · {plural(data.lessonCount, "leçon")} ·{" "}
                {formatDuration(data.durationMin)}
              </p>
            </div>
            {data.modules.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Le programme de ce cours est en cours de rédaction.
              </p>
            ) : (
              <Accordion
                type="multiple"
                defaultValue={nextModuleId ? [nextModuleId] : []}
                className="space-y-3"
              >
                {data.modules.map((module, index) => {
                  const doneInModule = module.lessonIds.filter((id) =>
                    enrollment?.completedLessonIds.includes(id),
                  ).length;
                  return (
                    <AccordionItem
                      key={module.id}
                      value={module.id}
                      className="overflow-hidden rounded-lg border border-border"
                    >
                      <AccordionTrigger className="bg-secondary/40 px-4 py-3 hover:no-underline">
                        <span className="flex min-w-0 items-center gap-3 text-left">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-semibold text-primary"
                            aria-hidden="true"
                          >
                            {index + 1}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-medium text-foreground">
                              <span className="sr-only">Module {index + 1} : </span>
                              {module.title}
                            </span>
                            <span className="block text-sm font-normal text-muted-foreground">
                              {plural(module.lessons.length, "leçon")} · {formatDuration(module.durationMin)}
                              {enrolled && ` · ${doneInModule}/${module.lessons.length} terminées`}
                            </span>
                          </span>
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-0">
                        <ul className="divide-y divide-border">
                          {module.lessons.map((lesson) => {
                            const Icon = LESSON_ICONS[lesson.type];
                            const completed = enrollment?.completedLessonIds.includes(lesson.id);
                            const canOpen = enrolled || isOwner || role === "admin";
                            const body = (
                              <>
                                <span
                                  className={cn(
                                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                                    completed
                                      ? "bg-success text-success-foreground"
                                      : "bg-secondary text-muted-foreground",
                                  )}
                                  aria-hidden="true"
                                >
                                  {completed ? (
                                    <CheckCircle2 className="h-4 w-4" />
                                  ) : (
                                    <Icon className="h-4 w-4" />
                                  )}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-medium text-foreground">
                                    {lesson.title}
                                  </span>
                                  <span className="block text-xs text-muted-foreground">
                                    {LESSON_TYPE_LABELS[lesson.type]} · {formatDuration(lesson.durationMin)}
                                    {completed && <span className="sr-only"> · terminée</span>}
                                  </span>
                                </span>
                              </>
                            );
                            return (
                              <li key={lesson.id}>
                                {canOpen ? (
                                  <Link
                                    to={`/courses/${course.id}/learn/${lesson.id}`}
                                    className="flex items-center gap-4 px-4 py-3 hover:bg-secondary/60 focus-visible:bg-secondary focus-visible:outline-none"
                                  >
                                    {body}
                                  </Link>
                                ) : (
                                  <div className="flex items-center gap-4 px-4 py-3">
                                    {body}
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          type="button"
                                          className="cursor-help rounded p-1 focus-ring"
                                          aria-label="Leçon verrouillée : inscrivez-vous pour y accéder"
                                        >
                                          <Lock
                                            className="h-4 w-4 text-muted-foreground"
                                            aria-hidden="true"
                                          />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        Inscrivez-vous pour accéder à cette leçon
                                      </TooltipContent>
                                    </Tooltip>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
              </Accordion>
            )}
          </section>

          <CourseReviews
            courseId={course.id}
            canReview={Boolean(enrollment) && role === "learner" && !isOwner}
          />
        </div>

        <aside aria-label="Inscription" className="lg:col-span-1">
          <div className="card-flat space-y-5 p-5 sm:p-6 lg:sticky lg:top-24">
            <CourseCover
              src={course.coverUrl}
              title={course.title}
              decorative={false}
              priority
              className="aspect-video w-full rounded-lg"
            />

            {awaitingConfirmation && (
              <p role="status" className="rounded-lg bg-secondary p-3 text-sm text-foreground">
                Paiement reçu : confirmation de votre inscription en cours…
              </p>
            )}
            {returnState === "success" && !enrollment && confirmTimedOut && (
              <p role="status" className="rounded-lg bg-secondary p-3 text-sm text-foreground">
                La confirmation du paiement tarde. Actualisez la page dans quelques instants ; en cas de
                souci, contactez-nous.
              </p>
            )}
            {enrolled ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Votre progression</span>
                  <span className="font-semibold text-foreground">
                    {data.progress}
                    {NBSP}%
                  </span>
                </div>
                <ProgressBar
                  value={data.progress}
                  size="lg"
                  label="Votre progression dans ce cours"
                  tone={done ? "success" : "primary"}
                />
                <p className="text-sm text-muted-foreground">
                  {plural(data.completed, "leçon terminée", "leçons terminées")} sur {data.lessonCount}
                </p>
                {resumeHref && (
                  <Button asChild size="lg" className="w-full">
                    <Link to={resumeHref}>
                      <PlayCircle aria-hidden="true" />
                      {ctaLabel}
                    </Link>
                  </Button>
                )}
              </div>
            ) : role === "learner" ? (
              <div className="space-y-4">
                <div className="text-center">
                  <p
                    className={cn(
                      "text-3xl font-bold",
                      isFree(course.priceEur) ? "text-success-strong" : "text-foreground",
                    )}
                  >
                    {formatPrice(course.priceEur)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {isFree(course.priceEur) ? "" : "TTC · "}Accès illimité · certificat inclus
                  </p>
                </div>
                <Button
                  size="lg"
                  className="w-full"
                  disabled={
                    enroll.isPending ||
                    awaitingConfirmation ||
                    course.status !== "published" ||
                    data.lessonCount === 0
                  }
                  onClick={() => (isFree(course.priceEur) ? doEnroll() : setPayOpen(true))}
                >
                  {enroll.isPending
                    ? "Inscription…"
                    : isFree(course.priceEur)
                      ? "S'inscrire gratuitement"
                      : "S'inscrire au cours"}
                </Button>
              </div>
            ) : (
              <div className="rounded-lg bg-secondary p-4 text-sm text-muted-foreground">
                {isOwner ? (
                  <>
                    Vous êtes le formateur de ce cours.
                    <Button asChild variant="outline" className="mt-3 w-full">
                      <Link to={`/instructor/courses/${course.id}/edit`}>Modifier le cours</Link>
                    </Button>
                  </>
                ) : (
                  "L'inscription aux cours est réservée à la vue apprenant."
                )}
              </div>
            )}

            <Button variant="outline" className="w-full" onClick={share}>
              <Share2 aria-hidden="true" />
              Partager
            </Button>

            {course.objectives.length > 0 && (
              <div>
                <h2 className="mb-3 font-semibold text-foreground">Ce que vous apprendrez</h2>
                <ul className="space-y-2">
                  {course.objectives.map((o) => (
                    <li key={o} className="flex items-start gap-2 text-sm">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-success-strong"
                        aria-hidden="true"
                      />
                      <span className="text-muted-foreground">{o}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      </div>

      <Dialog open={payOpen} onOpenChange={closePay}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isLiveApi ? "Paiement sécurisé" : "Paiement simulé"}</DialogTitle>
            <DialogDescription>
              {isLiveApi
                ? "Le paiement se fait sur la page sécurisée de notre prestataire, Stripe. Vous revenez ensuite sur le cours."
                : "Aucun paiement réel n'est effectué dans cette démo. La confirmation vous inscrit immédiatement au cours."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-4 rounded-lg border border-border p-4">
            <CourseCover src={course.coverUrl} title={course.title} className="h-14 w-20 rounded-md" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-foreground">{course.title}</p>
              <p className="text-sm text-muted-foreground">{fullName(instructor)}</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-foreground">{formatPrice(course.priceEur)}</p>
              <p className="text-xs text-muted-foreground">TTC</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Prix toutes taxes comprises : la TVA de votre pays est calculée au paiement, sans changer le
            total.
          </p>
          <div>
            <div className="flex items-start gap-3">
              <Checkbox
                id={waiverId}
                checked={waiver}
                onCheckedChange={(v) => {
                  setWaiver(v === true);
                  setWaiverError(null);
                }}
                aria-invalid={Boolean(waiverError)}
                aria-describedby={waiverError ? `${waiverId}-error` : undefined}
                className="mt-0.5"
              />
              <label htmlFor={waiverId} className="text-sm text-foreground">
                Je demande l'accès immédiat au cours et je renonce expressément à mon droit de rétractation de
                14 jours.
              </label>
            </div>
            {waiverError && (
              <p id={`${waiverId}-error`} role="alert" className="mt-1.5 text-sm text-destructive-strong">
                {waiverError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => closePay(false)} disabled={redirecting}>
              Annuler
            </Button>
            <Button onClick={doCheckout} disabled={checkout.isPending || redirecting}>
              {checkout.isPending || redirecting
                ? "Paiement…"
                : isLiveApi
                  ? "Continuer vers le paiement"
                  : `Payer ${formatPrice(course.priceEur)}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bioOpen} onOpenChange={setBioOpen}>
        <DialogContent>
          <DialogHeader className="items-center text-center sm:items-center sm:text-center">
            <UserAvatar user={instructor} size="xl" />
            <DialogTitle className="pt-2">{fullName(instructor)}</DialogTitle>
            <DialogDescription>Formateur sur LearnHub</DialogDescription>
          </DialogHeader>
          <p className="text-center text-sm text-foreground">
            {instructor.bio || "Ce formateur n'a pas encore rédigé sa présentation."}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
