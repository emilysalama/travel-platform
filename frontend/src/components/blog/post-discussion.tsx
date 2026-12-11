"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { FormAlert } from "@/components/common/error-state";
import { PaginationBar } from "@/components/common/pagination-bar";
import { ReportButton } from "@/components/blog/report-button";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiFetch } from "@/lib/api";
import { loginUrl } from "@/lib/auth/routes";
import { useCurrentUser } from "@/lib/auth/use-current-user";

export type PostComment = {
  _id: string;
  author: { _id?: string; name: string };
  body: string;
  createdAt: string;
};

type LikeState = { liked: boolean; likeCount: number };
type Discussion = LikeState & { comments: PostComment[] };
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const PAGE_SIZE = 10;

function subscribeToHash(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

function CommentForm({ initial = "", onSave, onCancel }: {
  initial?: string;
  onSave: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const id = useId();
  const [body, setBody] = useState(initial);
  const [validation, setValidation] = useState("");
  const save = useMutation({
    mutationFn: onSave,
    onSuccess: () => setBody(initial),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const value = body.trim();
    if (!value || value.length > 500) {
      setValidation("Enter a comment between 1 and 500 characters.");
      return;
    }
    setValidation("");
    save.mutate(value);
  }

  const error = save.error;
  return (
    <form className="space-y-2" onSubmit={submit}>
      <Label htmlFor={id}>{onCancel ? "Edit comment" : "Your comment"}</Label>
      <Textarea id={id} maxLength={500} value={body} disabled={save.isPending}
        onChange={(event) => { setBody(event.target.value); setValidation(""); save.reset(); }} />
      <FormAlert message={validation || (error instanceof ApiError ? error.fieldErrors.body || error.message : error?.message)} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : onCancel ? "Save comment" : "Post comment"}</Button>
        {onCancel && <Button type="button" variant="outline" disabled={save.isPending} onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

export function PostDiscussion({ postId, initialComments, initialLikeCount }: {
  postId: string;
  initialComments: PostComment[];
  initialLikeCount: number;
}) {
  const { data: user, isPending: checkingUser } = useCurrentUser();
  const client = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [page, setPage] = useState<number | null>(null);
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash, () => "");
  const path = `/blog/posts/${postId}`;
  const signIn = loginUrl(`/blog/${postId}#blog-comments`);
  const key = ["blog", "discussion", postId, user?.id] as const;
  const discussion = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    queryFn: ({ signal }) => apiFetch<Discussion>(path, { signal, cache: "no-store" }),
  });

  async function updateDiscussion(update: (current: Discussion) => Discussion) {
    await client.cancelQueries({ queryKey: key });
    client.setQueryData<Discussion>(key, (current) => current && update(current));
    await client.invalidateQueries({ queryKey: key });
  }

  const like = useMutation({
    mutationFn: (liked: boolean) => apiFetch<LikeState>(`${path}/like`, { method: liked ? "POST" : "DELETE" }),
    onSuccess: (result) => updateDiscussion((current) => ({ ...current, ...result })),
  });

  const count = discussion.data?.likeCount ?? initialLikeCount;
  const comments = discussion.data?.comments ?? initialComments;
  const totalPages = Math.max(1, Math.ceil(comments.length / PAGE_SIZE));
  const reportIndex = comments.findIndex((comment) => hash === `#report-comment-${comment._id}`);
  const visiblePage = Math.min(page ?? (reportIndex < 0 ? 1 : Math.floor(reportIndex / PAGE_SIZE) + 1), totalPages);
  const displayed = comments.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE);

  return (
    <section className="mt-8 space-y-4 border-t border-border pt-6" aria-labelledby="blog-comments">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">{count} {count === 1 ? "like" : "likes"}</p>
        {user ? (
          <Button type="button" variant="outline" aria-pressed={discussion.data?.liked}
            disabled={!discussion.data || like.isPending}
            onClick={() => like.mutate(!discussion.data?.liked)}>
            {discussion.data?.liked ? "Unlike" : "Like"}
          </Button>
        ) : !checkingUser && <Button asChild variant="outline"><Link href={signIn}>Sign in to like</Link></Button>}
      </div>
      <FormAlert message={like.error?.message || discussion.error?.message} />
      <h2 id="blog-comments" className="text-2xl font-medium">Comments</h2>
      {user ? (
        <CommentForm onSave={async (body) => {
          const comment = await apiFetch<PostComment>(`${path}/comments`, { method: "POST", body: { body } });
          await updateDiscussion((current) => ({
            ...current,
            comments: [...current.comments.filter((item) => item._id !== comment._id), comment],
          }));
          setPage(Math.ceil((comments.length + 1) / PAGE_SIZE));
        }} />
      ) : !checkingUser && <Button asChild variant="outline"><Link href={signIn}>Sign in to comment</Link></Button>}
      {displayed.length ? (
        <ol className="divide-y divide-border">
          {displayed.map((comment) => (
            <li key={comment._id} className="space-y-2 py-3">
              <p className="text-sm text-muted-foreground">
                {comment.author._id ? <Link className="text-primary hover:underline" href={`/blog/authors/${comment.author._id}`}>{comment.author.name}</Link> : comment.author.name}
                {" · "}<time dateTime={comment.createdAt}>{dateFormat.format(new Date(comment.createdAt))}</time>
              </p>
              {editing === comment._id && user?.id === comment.author._id ? (
                <CommentForm initial={comment.body} onCancel={() => setEditing(null)} onSave={async (body) => {
                  const updated = await apiFetch<PostComment>(`/blog/comments/${comment._id}`, { method: "PATCH", body: { body } });
                  await updateDiscussion((current) => ({
                    ...current, comments: current.comments.map((item) => item._id === updated._id ? updated : item),
                  }));
                  setEditing(null);
                }} />
              ) : <p className="whitespace-pre-wrap wrap-break-word">{comment.body}</p>}
              <div className="flex flex-wrap gap-2">
                <ReportButton targetType="comment" targetId={comment._id} />
                {user && user.id === comment.author._id && (
                  <>
                    {editing !== comment._id && <Button type="button" variant="outline" size="sm" onClick={() => setEditing(comment._id)}>Edit</Button>}
                    <ConfirmDialog title="Delete this comment?" destructive confirmLabel="Delete comment"
                      trigger={<Button type="button" size="sm" variant="destructive">Delete</Button>}
                      onConfirm={async () => {
                        await apiFetch(`/blog/comments/${comment._id}`, { method: "DELETE" });
                        await updateDiscussion((current) => ({
                          ...current, comments: current.comments.filter((item) => item._id !== comment._id),
                        }));
                        setEditing((id) => id === comment._id ? null : id);
                      }} />
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : <EmptyState title="No comments yet" />}
      <PaginationBar page={visiblePage} totalPages={totalPages} onPageChange={setPage} />
    </section>
  );
}