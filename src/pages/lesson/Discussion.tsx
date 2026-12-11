import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/common/UserAvatar";
import { ErrorState } from "@/components/common/ErrorState";
import { Skeleton } from "@/components/common/Skeletons";
import { useAddComment, useComments } from "@/hooks/queries";
import type { CommentView } from "@/data/api";
import { fullName } from "@/domain/selectors";
import { errorMessage } from "@/lib/errors";
import { formatRelative } from "@/lib/format";
import { ROLE_LABELS } from "@/domain/labels";

function CommentForm({
  lessonId,
  parentId,
  onDone,
  focusOnMount = false,
}: {
  lessonId: string;
  parentId?: string;
  onDone?: () => void;
  focusOnMount?: boolean;
}) {
  const [body, setBody] = useState("");
  const add = useAddComment();
  const id = `comment-${parentId ?? "new"}-${lessonId}`;
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate(
      { lessonId, body, parentId },
      {
        onSuccess: () => {
          setBody("");
          toast.success(parentId ? "Réponse publiée" : "Commentaire publié");
          onDone?.();
        },
        onError: (err) => toast.error("Publication impossible", { description: errorMessage(err) }),
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor={id} className={parentId ? "sr-only" : undefined}>
        {parentId ? "Votre réponse" : "Poser une question ou partager une remarque"}
      </Label>
      <Textarea
        ref={ref}
        id={id}
        rows={parentId ? 2 : 3}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={add.isPending || body.trim().length < 2}>
          {add.isPending ? "Publication…" : parentId ? "Répondre" : "Publier"}
        </Button>
        {onDone && (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Annuler
          </Button>
        )}
      </div>
    </form>
  );
}

function CommentItem({
  comment,
  replies,
  lessonId,
}: {
  comment: CommentView;
  replies: CommentView[];
  lessonId: string;
}) {
  const [replying, setReplying] = useState(false);
  return (
    <li className="rounded-lg border border-border bg-card p-4">
      <article className="flex gap-3">
        <UserAvatar user={comment.author} size="md" />
        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-baseline gap-x-2">
            <p className="font-medium text-foreground">{fullName(comment.author)}</p>
            {comment.author.role !== "learner" && (
              <span className="text-xs font-medium text-primary">{ROLE_LABELS[comment.author.role]}</span>
            )}
            <time dateTime={comment.createdAt} className="text-xs text-muted-foreground">
              {formatRelative(comment.createdAt)}
            </time>
          </header>
          <p className="mt-1 whitespace-pre-line text-sm text-foreground">{comment.body}</p>
          {replies.length > 0 && (
            <ul className="mt-3 space-y-3 border-l-2 border-border pl-4">
              {replies.map((r) => (
                <li key={r.id} className="flex gap-3">
                  <UserAvatar user={r.author} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm">
                      <span className="font-medium text-foreground">{fullName(r.author)}</span>{" "}
                      <time dateTime={r.createdAt} className="text-xs text-muted-foreground">
                        {formatRelative(r.createdAt)}
                      </time>
                    </p>
                    <p className="whitespace-pre-line text-sm text-foreground">{r.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2">
            {replying ? (
              <CommentForm
                lessonId={lessonId}
                parentId={comment.id}
                onDone={() => setReplying(false)}
                focusOnMount
              />
            ) : (
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setReplying(true)}>
                Répondre
                <span className="sr-only"> à {fullName(comment.author)}</span>
              </Button>
            )}
          </div>
        </div>
      </article>
    </li>
  );
}

export function Discussion({ lessonId, canPost }: { lessonId: string; canPost: boolean }) {
  const comments = useComments(lessonId);
  if (comments.isPending) return <Skeleton className="h-32 w-full" />;
  if (comments.isError) return <ErrorState error={comments.error} onRetry={() => comments.refetch()} />;
  const roots = comments.data.filter((c) => !c.parentId);
  const repliesOf = (id: string) => comments.data.filter((c) => c.parentId === id);

  return (
    <div className="space-y-6">
      {canPost ? (
        <CommentForm lessonId={lessonId} />
      ) : (
        <p className="rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
          Inscrivez-vous au cours pour participer à la discussion.
        </p>
      )}
      {roots.length === 0 ? (
        <div className="flex flex-col items-center py-6 text-center text-sm text-muted-foreground">
          <MessageSquare className="mb-2 h-6 w-6" aria-hidden="true" />
          Aucun commentaire pour l'instant. Lancez la discussion !
        </div>
      ) : (
        <ul className="space-y-4">
          {roots.map((c) => (
            <CommentItem key={c.id} comment={c} replies={repliesOf(c.id)} lessonId={lessonId} />
          ))}
        </ul>
      )}
    </div>
  );
}
