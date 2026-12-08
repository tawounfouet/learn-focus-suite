import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ErrorState } from "./ErrorState";
import { PageSkeleton } from "./Skeletons";
import { NotFoundError } from "@/data/api";
import { NotFoundContent } from "@/pages/NotFound";

interface Props<T> {
  query: UseQueryResult<T>;
  skeleton?: ReactNode;
  notFound?: ReactNode;
  children: (data: T) => ReactNode;
}

/** Gère les états chargement / erreur / introuvable d'une requête, puis rend les données. */
export function QueryState<T>({ query, skeleton, notFound, children }: Props<T>) {
  if (query.isPending) return <>{skeleton ?? <PageSkeleton />}</>;
  if (query.isError) {
    if (query.error instanceof NotFoundError)
      return <>{notFound ?? <NotFoundContent message={query.error.message} />}</>;
    return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  }
  return <>{children(query.data)}</>;
}
