import { useMemo, useState } from "react";
import { useSearchText } from "@/hooks/use-search-text";
import { useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Ban,
  Download,
  MoreHorizontal,
  RotateCcw,
  Search,
  UserCog,
  UserPlus,
  Users as UsersIcon,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/Skeletons";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Pill, UserStatusBadge } from "@/components/common/Badges";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminUsers, useCreateUser, useSetUserRole, useSetUserStatus } from "@/hooks/queries";
import type { AdminUserRow } from "@/data/api";
import type { Role, User } from "@/domain/types";
import { ROLE_LABELS, USER_STATUS_LABELS } from "@/domain/labels";
import { fullName } from "@/domain/selectors";
import { downloadCsv } from "@/lib/csv";
import { errorMessage } from "@/lib/errors";
import { isLiveApi } from "@/lib/runtime";
import { formatDate, formatRelative, normalizeText, plural } from "@/lib/format";

const ROLES: Role[] = ["learner", "instructor", "admin"];
const ROLE_TONES = { learner: "primary", instructor: "success", admin: "warning" } as const;
const PAGE_SIZE = 12;

export default function AdminUsers() {
  const query = useAdminUsers();
  const setRole = useSetUserRole();
  const setStatus = useSetUserStatus();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useSearchText();
  const [role, setRoleFilter] = useState<"all" | Role>("all");
  const [status, setStatusFilter] = useState<"all" | User["status"]>("all");
  const [page, setPage] = useState(1);
  const [toSuspend, setToSuspend] = useState<User | null>(null);
  const createOpen = params.get("new") === "1";
  const setCreateOpen = (open: boolean) => setParams(open ? { new: "1" } : {}, { replace: true });

  const rows = useMemo(() => query.data ?? [], [query.data]);
  const filtered = useMemo(() => {
    const needle = normalizeText(q);
    return rows.filter(
      ({ user }) =>
        (role === "all" || user.role === role) &&
        (status === "all" || user.status === status) &&
        (!needle || normalizeText(`${fullName(user)} ${user.email}`).includes(needle)),
    );
  }, [rows, q, role, status]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const changeRole = (user: User, next: Role) =>
    setRole.mutate(
      { userId: user.id, role: next },
      {
        onSuccess: () =>
          toast.success("Rôle modifié", {
            description: `${fullName(user)} est maintenant ${ROLE_LABELS[next].toLowerCase()}.`,
          }),
        onError: (e) => toast.error("Modification impossible", { description: errorMessage(e) }),
      },
    );

  const changeStatus = (user: User, next: User["status"]) =>
    setStatus.mutate(
      { userId: user.id, status: next },
      {
        onSuccess: () =>
          toast.success(next === "suspended" ? "Compte suspendu" : "Compte réactivé", {
            description: fullName(user),
          }),
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  const actions = ({ user }: AdminUserRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Actions pour ${fullName(user)}`}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <UserCog className="mr-2 h-4 w-4" aria-hidden="true" />
            Changer le rôle
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={user.role}
              onValueChange={(v) => v !== user.role && changeRole(user, v as Role)}
            >
              {ROLES.map((r) => (
                <DropdownMenuRadioItem key={r} value={r}>
                  {ROLE_LABELS[r]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem asChild>
          <a href={`mailto:${user.email}`}>Écrire par e-mail</a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {user.status === "active" ? (
          <DropdownMenuItem
            onSelect={() => setToSuspend(user)}
            className="text-destructive-strong focus:text-destructive-strong"
          >
            <Ban className="mr-2 h-4 w-4" aria-hidden="true" />
            Suspendre le compte
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => changeStatus(user, "active")}>
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
            Réactiver le compte
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <>
      <PageHeader
        title="Utilisateurs"
        description="Gérez les comptes, les rôles et les accès."
        actions={
          <>
            <Button
              variant="outline"
              disabled={filtered.length === 0}
              onClick={() =>
                downloadCsv(
                  "utilisateurs.csv",
                  [
                    "Nom",
                    "E-mail",
                    "Rôle",
                    "Statut",
                    "Inscription",
                    "Dernière activité",
                    "Inscriptions aux cours",
                  ],
                  filtered.map(({ user, enrollments }) => [
                    fullName(user),
                    user.email,
                    ROLE_LABELS[user.role],
                    USER_STATUS_LABELS[user.status],
                    formatDate(user.joinedAt),
                    formatDate(user.lastActiveAt),
                    enrollments,
                  ]),
                )
              }
            >
              <Download aria-hidden="true" />
              Exporter en CSV
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <UserPlus aria-hidden="true" />
              Ajouter un utilisateur
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_auto_auto]">
        <div className="relative sm:col-span-2 xl:col-span-1">
          <label htmlFor="users-search" className="sr-only">
            Rechercher un utilisateur
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="users-search"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Nom ou e-mail…"
            className="pl-9"
          />
        </div>
        <Select
          value={role}
          onValueChange={(v) => {
            setRoleFilter(v as typeof role);
            setPage(1);
          }}
        >
          <SelectTrigger className="xl:w-48" aria-label="Filtrer par rôle">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les rôles</SelectItem>
            {ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatusFilter(v as typeof status);
            setPage(1);
          }}
        >
          <SelectTrigger className="xl:w-44" aria-label="Filtrer par statut">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            <SelectItem value="active">Actifs</SelectItem>
            <SelectItem value="suspended">Suspendus</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {query.isPending ? (
        <TableSkeleton />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : filtered.length === 0 ? (
        <div className="card-flat">
          <EmptyState
            icon={UsersIcon}
            title="Aucun utilisateur ne correspond"
            description="Modifiez la recherche ou les filtres."
          />
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
            {plural(filtered.length, "utilisateur")}
          </p>
          <div className="card-flat relative hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px]">
              <caption className="sr-only">
                Utilisateurs de la plateforme, du plus récent au plus ancien
              </caption>
              <thead className="border-b border-border bg-secondary/50">
                <tr className="text-left text-xs font-medium text-muted-foreground">
                  <th scope="col" className="px-4 py-3">
                    Utilisateur
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Rôle
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Statut
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Activité
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Inscrit le
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.map((row) => (
                  <tr key={row.user.id} className="hover:bg-secondary/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar user={row.user} size="sm" />
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">{fullName(row.user)}</p>
                          <p className="truncate text-sm text-muted-foreground">{row.user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Pill tone={ROLE_TONES[row.user.role]}>{ROLE_LABELS[row.user.role]}</Pill>
                    </td>
                    <td className="px-4 py-3">
                      <UserStatusBadge status={row.user.status} />
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {row.user.role === "instructor"
                        ? plural(row.coursesOwned, "cours", "cours")
                        : plural(row.enrollments, "inscription")}
                      <span className="block text-xs">vu {formatRelative(row.user.lastActiveAt)}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {formatDate(row.user.joinedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">{actions(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {visible.map((row) => (
              <li key={row.user.id} className="card-flat flex items-start gap-3 p-4">
                <UserAvatar user={row.user} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">{fullName(row.user)}</p>
                  <p className="truncate text-sm text-muted-foreground">{row.user.email}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Pill tone={ROLE_TONES[row.user.role]}>{ROLE_LABELS[row.user.role]}</Pill>
                    <UserStatusBadge status={row.user.status} />
                  </div>
                </div>
                {actions(row)}
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                Précédent
              </Button>
              <p className="text-sm text-muted-foreground">
                Page {current} sur {pages}
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                Suivant
              </Button>
            </nav>
          )}
        </>
      )}

      <ConfirmDialog
        open={toSuspend !== null}
        onOpenChange={(o) => !o && setToSuspend(null)}
        title={`Suspendre ${toSuspend ? fullName(toSuspend) : ""} ?`}
        description="La personne ne pourra plus se connecter tant que son compte n'est pas réactivé. Ses données sont conservées."
        confirmLabel="Suspendre"
        destructive
        onConfirm={() => toSuspend && changeStatus(toSuspend, "suspended")}
      />
      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}

const userSchema = z.object({
  firstName: z.string().trim().min(1, "Indiquez le prénom.").max(50),
  lastName: z.string().trim().min(1, "Indiquez le nom.").max(50),
  email: z.string().trim().email("Adresse e-mail invalide."),
  role: z.enum(["learner", "instructor", "admin"]),
});
type UserForm = z.infer<typeof userSchema>;

function CreateUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateUser();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<UserForm>({
    resolver: zodResolver(userSchema),
    defaultValues: { firstName: "", lastName: "", email: "", role: "learner" },
  });
  const role = watch("role");

  const close = (o: boolean) => {
    if (!o) reset();
    onOpenChange(o);
  };

  const onSubmit = handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: (u) => {
        toast.success("Utilisateur créé", {
          description: isLiveApi
            ? `${fullName(u)} (${ROLE_LABELS[u.role].toLowerCase()}) · une invitation lui a été envoyée par e-mail pour choisir son mot de passe.`
            : `${fullName(u)} (${ROLE_LABELS[u.role].toLowerCase()})`,
        });
        close(false);
      },
      onError: (e) => toast.error("Création impossible", { description: errorMessage(e) }),
    }),
  );

  const field = (
    name: "firstName" | "lastName" | "email",
    label: string,
    type = "text",
    autoComplete?: string,
  ) => (
    <div>
      <Label htmlFor={`new-${name}`}>{label}</Label>
      <Input
        id={`new-${name}`}
        type={type}
        autoComplete={autoComplete}
        className="mt-1.5"
        aria-invalid={Boolean(errors[name])}
        aria-describedby={errors[name] ? `new-${name}-error` : undefined}
        {...register(name)}
      />
      {errors[name] && (
        <p id={`new-${name}-error`} className="mt-1 text-sm text-destructive-strong">
          {errors[name]?.message}
        </p>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajouter un utilisateur</DialogTitle>
          <DialogDescription>Dans la démo, aucune invitation n'est envoyée par e-mail.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {field("firstName", "Prénom", "text", "off")}
            {field("lastName", "Nom", "text", "off")}
          </div>
          {field("email", "Adresse e-mail", "email", "off")}
          <div>
            <Label htmlFor="new-role">Rôle</Label>
            <Select value={role} onValueChange={(v) => setValue("role", v as Role)}>
              <SelectTrigger id="new-role" className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Création…" : "Créer le compte"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
