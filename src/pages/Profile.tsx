import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Calendar, Camera, Mail, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/common/PageHeader";
import { QueryState } from "@/components/common/QueryState";
import { UserAvatar } from "@/components/common/UserAvatar";
import { TagInput } from "@/components/common/TagInput";
import { UnsavedChangesGuard } from "@/components/common/UnsavedChangesGuard";
import { useCurrentUser, useLearnerDashboard, useUpdateProfile } from "@/hooks/queries";
import { useDemoSession } from "@/session/DemoSession";
import type { User } from "@/domain/types";
import { ROLE_LABELS } from "@/domain/labels";
import { errorMessage } from "@/lib/errors";
import { readImageFile } from "@/lib/image";
import { formatDuration, formatMonthYear, plural } from "@/lib/format";

const schema = z.object({
  firstName: z.string().trim().min(1, "Indiquez votre prénom.").max(50, "50 caractères maximum."),
  lastName: z.string().trim().min(1, "Indiquez votre nom.").max(50, "50 caractères maximum."),
  location: z.string().trim().max(80, "80 caractères maximum."),
  bio: z.string().trim().max(300, "300 caractères maximum."),
  interests: z.array(z.string()).max(10, "10 centres d'intérêt maximum."),
  avatarDataUrl: z.string().nullable(),
});
type FormValues = z.infer<typeof schema>;

const toForm = (u: User): FormValues => ({
  firstName: u.firstName,
  lastName: u.lastName,
  location: u.location,
  bio: u.bio,
  interests: u.interests,
  avatarDataUrl: u.avatarDataUrl ?? null,
});

export default function Profile() {
  const user = useCurrentUser();
  return (
    <>
      <PageHeader
        title="Mon profil"
        description="Ces informations sont visibles par les formateurs et les autres apprenants."
      />
      <QueryState query={user}>{(u) => <ProfileForm key={u.id} user={u} />}</QueryState>
    </>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-sm text-destructive-strong">
      {message}
    </p>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { role } = useDemoSession();
  const update = useUpdateProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm(user) });

  const avatar = watch("avatarDataUrl");
  const firstName = watch("firstName");
  const lastName = watch("lastName");
  const bio = watch("bio");

  const onSubmit = handleSubmit((values) =>
    update.mutate(values, {
      onSuccess: (saved) => {
        reset(toForm(saved));
        toast.success("Profil enregistré");
      },
      onError: (e) => toast.error("Enregistrement impossible", { description: errorMessage(e) }),
    }),
  );

  const onPickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPhotoError(null);
      setValue("avatarDataUrl", await readImageFile(file, 256), { shouldDirty: true });
    } catch (e) {
      setPhotoError(errorMessage(e));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <>
      <UnsavedChangesGuard when={isDirty && !update.isPending} />
      <form onSubmit={onSubmit} noValidate className="card-flat p-5 sm:p-6">
        <div className="flex flex-col gap-8 md:flex-row">
          <div className="flex flex-col items-center gap-3 md:w-48">
            <UserAvatar
              user={{
                firstName: firstName || user.firstName,
                lastName: lastName || user.lastName,
                avatarDataUrl: avatar ?? undefined,
              }}
              size="xl"
              decorative={false}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              id="avatar-input"
              tabIndex={-1}
              aria-label="Choisir une photo de profil"
              onChange={(e) => onPickPhoto(e.target.files?.[0])}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Camera aria-hidden="true" />
              {avatar ? "Changer la photo" : "Ajouter une photo"}
            </Button>
            {avatar && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setValue("avatarDataUrl", null, { shouldDirty: true })}
              >
                <Trash2 aria-hidden="true" />
                Retirer la photo
              </Button>
            )}
            {photoError && (
              <p role="alert" className="text-center text-sm text-destructive-strong">
                {photoError}
              </p>
            )}
          </div>

          <div className="flex-1 space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="firstName">Prénom</Label>
                <Input
                  id="firstName"
                  className="mt-1.5"
                  autoComplete="given-name"
                  aria-invalid={Boolean(errors.firstName)}
                  aria-describedby={errors.firstName ? "firstName-error" : undefined}
                  {...register("firstName")}
                />
                <FieldError id="firstName-error" message={errors.firstName?.message} />
              </div>
              <div>
                <Label htmlFor="lastName">Nom</Label>
                <Input
                  id="lastName"
                  className="mt-1.5"
                  autoComplete="family-name"
                  aria-invalid={Boolean(errors.lastName)}
                  aria-describedby={errors.lastName ? "lastName-error" : undefined}
                  {...register("lastName")}
                />
                <FieldError id="lastName-error" message={errors.lastName?.message} />
              </div>
              <div>
                <p className="text-sm font-medium leading-none">Adresse e-mail</p>
                <p className="mt-1.5 flex h-10 items-center gap-2 rounded-md border border-input bg-secondary/60 px-3 text-sm text-muted-foreground">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {user.email}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Non modifiable dans la démo.</p>
              </div>
              <div>
                <Label htmlFor="location">Ville</Label>
                <Input
                  id="location"
                  className="mt-1.5"
                  autoComplete="address-level2"
                  aria-invalid={Boolean(errors.location)}
                  aria-describedby={errors.location ? "location-error" : undefined}
                  {...register("location")}
                />
                <FieldError id="location-error" message={errors.location?.message} />
              </div>
            </div>

            <div>
              <Label htmlFor="bio">Présentation</Label>
              <Textarea
                id="bio"
                rows={4}
                className="mt-1.5 resize-none"
                aria-invalid={Boolean(errors.bio)}
                aria-describedby="bio-hint bio-error"
                {...register("bio")}
              />
              <p id="bio-hint" className="mt-1 text-xs text-muted-foreground">
                {bio.length}/300 caractères
              </p>
              <FieldError id="bio-error" message={errors.bio?.message} />
            </div>

            <div>
              <Label htmlFor="interests">Centres d'intérêt</Label>
              <div className="mt-1.5">
                <Controller
                  control={control}
                  name="interests"
                  render={({ field }) => (
                    <TagInput
                      id="interests"
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Ajouter un centre d'intérêt puis Entrée"
                      describedBy="interests-hint"
                    />
                  )}
                />
              </div>
              <p id="interests-hint" className="mt-1 text-xs text-muted-foreground">
                Ils servent à vous recommander des cours. 10 au maximum.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                {ROLE_LABELS[role]} depuis {formatMonthYear(user.joinedAt)}
              </p>
              {/* Empilés sur mobile : côte à côte, les deux boutons dépassent de la carte à 360 px. */}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full sm:w-auto"
                  disabled={!isDirty || update.isPending}
                  onClick={() => reset(toForm(user))}
                >
                  Annuler les modifications
                </Button>
                <Button type="submit" className="w-full sm:w-auto" disabled={!isDirty || update.isPending}>
                  {update.isPending ? "Enregistrement…" : "Enregistrer"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </form>
      {role === "learner" && <LearnerStats />}
    </>
  );
}

function LearnerStats() {
  const dashboard = useLearnerDashboard();
  if (!dashboard.data) return null;
  const o = dashboard.data.overview;
  const items = [
    { label: "Cours terminés", value: String(o.completed) },
    { label: "Ce mois-ci", value: formatDuration(o.minutesThisMonth) },
    { label: "Certificats", value: String(o.certificates) },
    { label: "Série en cours", value: plural(o.streak, "jour") },
  ];
  return (
    <section aria-label="Vos statistiques" className="mt-6">
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {items.map((i) => (
          <div key={i.label} className="card-flat flex flex-col-reverse p-4 text-center">
            <dt className="text-sm text-muted-foreground">{i.label}</dt>
            <dd className="text-2xl font-bold text-foreground">{i.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
