"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { refreshBlogPost } from "@/components/blog/refresh-blog-post";
import { ImageUploader } from "@/components/blog/image-uploader";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiFetch } from "@/lib/api";

type Status = "Draft" | "Published";
export type EditablePost = {
  _id: string;
  title: string;
  body: string;
  status: Status;
  tags: string[];
  images: string[];
  itineraryId?: string | null;
};

type MyItineraryOption = {
  _id: string;
  title: string;
  isPublic?: boolean;
};

export function PostEditor({ post }: { post?: EditablePost }) {
  const router = useRouter();
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [tagInputs, setTagInputs] = useState(() => Array.from({ length: 5 }, (_, index) => post?.tags[index] ?? ""));
  const [images, setImages] = useState(post?.images ?? []);
  const [itineraryId, setItineraryId] = useState<string>(post?.itineraryId ?? "none");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const itinerariesQuery = useQuery({
    queryKey: ["my-itineraries-for-blog-editor"],
    queryFn: async () => {
      const res = await apiFetch<{ data?: MyItineraryOption[] } | MyItineraryOption[]>("/itineraries", {
        query: { page: 1 },
      });
      return Array.isArray(res) ? res : (res.data ?? []);
    },
    retry: false,
  });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || uploading) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const status: Status = submitter?.value === "Published" ? "Published" : post?.status ?? "Draft";
    const tags = tagInputs.map((tag) => tag.trim()).filter(Boolean);
    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = "Enter a title.";
    if (!body.trim()) nextErrors.body = "Enter the post body.";
    if (tags.length > 5 || tags.some((tag) => tag.length > 30)) {
      nextErrors.tags = "Enter up to five tags, each 30 characters or fewer.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    try {
      await apiFetch(post ? `/blog/posts/${post._id}` : "/blog/posts", {
        method: post ? "PATCH" : "POST",
        body: {
          title: title.trim(),
          body: body.trim(),
          tags,
          images,
          status,
          itineraryId: itineraryId === "none" ? null : itineraryId,
        },
      });
      if (post) await refreshPublicPage(post._id);
      toast.success(status === "Draft" ? "Draft saved." : post?.status === "Published" ? "Post updated." : "Post published.");
      router.replace("/blog/mine");
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length
        ? error.fieldErrors
        : { form: error instanceof Error ? error.message : "Could not save the post." });
    } finally {
      setSaving(false);
    }
  }

  async function refreshPublicPage(id: string) {
    const refreshed = await refreshBlogPost(id).catch(() => false);
    if (!refreshed) toast.warning("Post updated. The public page may take a minute to refresh.");
  }

  async function deletePost(id: string) {
    await apiFetch(`/blog/posts/${id}`, { method: "DELETE" });
    await refreshPublicPage(id);
    toast.success("Post deleted.");
    router.replace("/blog/mine");
    router.refresh();
  }

  return (
    <form className="space-y-5" onSubmit={save}>
      <fieldset className="space-y-5" disabled={saving}>
        <div className="space-y-2">
          <Label htmlFor="post-title">Title</Label>
          <Input id="post-title" value={title} onChange={(event) => setTitle(event.target.value)} aria-invalid={Boolean(errors.title)} />
          <FormAlert message={errors.title} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="post-body">Body</Label>
          <Textarea id="post-body" rows={10} value={body} onChange={(event) => setBody(event.target.value)} aria-invalid={Boolean(errors.body)} />
          <FormAlert message={errors.body} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Tags</p>
          <p id="post-tags-help" className="text-sm text-muted-foreground">Optional. Each tag can have up to 30 characters.</p>
          {tagInputs.map((tag, index) => (
            <div key={index} className="space-y-1">
              <Label htmlFor={`post-tag-${index}`}>Tag {index + 1}</Label>
              <Input
                id={`post-tag-${index}`}
                value={tag}
                onChange={(event) => setTagInputs((current) => current.map((value, slot) => slot === index ? event.target.value : value))}
                aria-invalid={Boolean(errors.tags)}
                aria-describedby="post-tags-help"
              />
            </div>
          ))}
          <FormAlert message={errors.tags} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="post-itinerary">Attach itinerary (optional)</Label>
          <p className="text-sm text-muted-foreground">
            Link one of your itineraries to this post. Public itineraries appear as a card for all readers.
          </p>
          <Select value={itineraryId} onValueChange={setItineraryId}>
            <SelectTrigger id="post-itinerary" className="w-full">
              <SelectValue placeholder="No itinerary attached" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {(itinerariesQuery.data ?? []).map((it) => (
                <SelectItem key={it._id} value={it._id}>
                  {it.title} ({it.isPublic ? "Public" : "Private"})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormAlert message={errors.itineraryId} />
        </div>
        <div className="space-y-3">
          {images.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {images.map((src, index) => (
                <li key={src} className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- uploads are served through the API rewrite */}
                  <img src={src} alt={`Attached image ${index + 1}`} className="rounded-lg border border-border" />
                  <Button type="button" variant="outline" size="sm" onClick={() => setImages((current) => current.filter((url) => url !== src))}>
                    Remove image {index + 1}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <ImageUploader context="post" maxFiles={5 - images.length} onUploadingChange={setUploading} onUploaded={(urls) => setImages((current) => [...current, ...urls])} />
          <FormAlert message={errors.images} />
        </div>
      </fieldset>
      <FormAlert message={errors.form} />
      <div className="flex flex-wrap gap-2">
        {post?.status !== "Published" && <Button type="submit" variant="outline" disabled={saving || uploading}>Save draft</Button>}
        <Button type="submit" value="Published" disabled={saving || uploading}>{post?.status === "Published" ? "Save changes" : "Publish"}</Button>
        <Button asChild variant="ghost"><Link href="/blog/mine">Cancel</Link></Button>
        {post && <ConfirmDialog title="Delete this post?" description="Its comments will also be deleted."
          destructive confirmLabel="Delete post" onConfirm={() => deletePost(post._id)}
          trigger={<Button type="button" variant="destructive" disabled={saving || uploading}>Delete post</Button>} />}
      </div>
    </form>
  );
}