import { Link } from "react-router";
import { BookOpen, GraduationCap } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { CourseCard } from "@/components/common/CourseCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CardGridSkeleton } from "@/components/common/Skeletons";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMyCourses } from "@/hooks/queries";
import type { MyCourse } from "@/data/api";

function Grid({ items, empty }: { items: MyCourse[]; empty: string }) {
  if (items.length === 0) {
    return (
      <div className="card-flat">
        <EmptyState
          icon={BookOpen}
          title={empty}
          action={
            <Button asChild>
              <Link to="/catalog">Parcourir le catalogue</Link>
            </Button>
          }
        />
      </div>
    );
  }
  return (
    <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((c) => (
        <li key={c.course.id} className="flex">
          <CourseCard item={c} variant="progress" className="w-full" />
        </li>
      ))}
    </ul>
  );
}

export default function MyCourses() {
  const query = useMyCourses();
  const items = query.data ?? [];
  const inProgress = items.filter((c) => !c.enrollment.completedAt);
  const done = items.filter((c) => c.enrollment.completedAt);

  return (
    <>
      <PageHeader
        title="Mes cours"
        description="Tous les cours auxquels vous êtes inscrit, du plus récemment suivi au plus ancien."
      />
      {query.isPending ? (
        <CardGridSkeleton count={3} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <div className="card-flat">
          <EmptyState
            icon={GraduationCap}
            title="Vous n'êtes inscrit à aucun cours"
            description="Le catalogue propose des cours gratuits pour bien démarrer."
            action={
              <Button asChild>
                <Link to="/catalog">Découvrir le catalogue</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <Tabs defaultValue="in-progress">
          <TabsList>
            <TabsTrigger value="in-progress">En cours ({inProgress.length})</TabsTrigger>
            <TabsTrigger value="done">Terminés ({done.length})</TabsTrigger>
            <TabsTrigger value="all">Tous ({items.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="in-progress" className="mt-6">
            <Grid items={inProgress} empty="Aucun cours en cours" />
          </TabsContent>
          <TabsContent value="done" className="mt-6">
            <Grid items={done} empty="Aucun cours terminé pour l'instant" />
          </TabsContent>
          <TabsContent value="all" className="mt-6">
            <Grid items={items} empty="Aucun cours" />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
