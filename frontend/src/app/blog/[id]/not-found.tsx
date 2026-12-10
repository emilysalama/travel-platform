"use client";
// GEN-10: hidden content is visible only to its author and admins. The cached public
// page has no cookies, so a hidden post is "not found" there. This view asks the API
// again with the viewer's login: the author and admins get the post with a notice,
// everyone else keeps the normal "Page not found" (the response stays a 404).
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { EmptyState } from "@/components/common/empty-state";
import { ListSkeleton } from "@/components/common/loading";
import { PageContainer } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth/use-current-user";

type HiddenPost = {
  title: string;
  author: { _id?: string; name: string };
  createdAt: string;
  body: string;
  tags: string[];
  images: string[];
  isHidden?: boolean;
  attachedItinerary?: { id: string; title: string; isPublic: boolean } | null;
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

function PostNotFound() {
  return (
    <PageContainer>
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist or is not available to you."
        action={<Button asChild><Link href="/">Go to the home page</Link></Button>}
      />
    </PageContainer>
  );
}

export default function BlogPostNotFound() {
  const { id = "" } = useParams<{ id: string }>();
  const validId = /^[a-f0-9]{24}$/i.test(id);
  const { data: user, isPending: checkingUser } = useCurrentUser();
  const hidden = useQuery({
    queryKey: ["blog", "hidden-post", id, user?.id],
    enabled: validId && Boolean(user),
    retry: false,
    queryFn: ({ signal }) => apiFetch<HiddenPost>(`/blog/posts/${id}`, { signal, cache: "no-store" }),
  });

  if (validId && (checkingUser || (user && hidden.isPending))) {
    return <PageContainer className="max-w-3xl"><ListSkeleton /></PageContainer>;
  }
  const post = hidden.data;
  if (!post) return <PostNotFound />;

  return (
    <PageContainer className="max-w-3xl">
      <Link href="/blog" className="text-sm text-primary hover:underline">Back to blog</Link>
      <p role="status" className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted p-3 text-sm">
        <Badge variant="outline">Hidden</Badge>
        {post.isHidden
          ? "This post was hidden by an admin. Only its author and admins can see it."
          : "Only its author and admins can see this post."}
      </p>
      <article className="mt-4 space-y-6">
        <header className="space-y-3">
          <h1 className="text-3xl font-medium sm:text-4xl">{post.title}</h1>
          <p className="text-sm text-muted-foreground">
            {post.author._id ? (
              <Link className="text-primary hover:underline" href={`/blog/authors/${post.author._id}`}>{post.author.name}</Link>
            ) : post.author.name}
            {" · "}<time dateTime={post.createdAt}>{dateFormat.format(new Date(post.createdAt))}</time>
          </p>
          {post.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {[...new Set(post.tags)].map((tag) => (
                <li key={tag}><Badge variant="secondary">{tag}</Badge></li>
              ))}
            </ul>
          )}
        </header>
        <p className="whitespace-pre-wrap wrap-break-word">{post.body}</p>
        {post.images.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2" aria-label="Post images">
            {[...new Set(post.images)].map((src, index) => (
              <li key={src}>
                {/* eslint-disable-next-line @next/next/no-img-element -- stored images are served by the backend rewrite */}
                <img src={src} alt={`Image ${index + 1} attached to ${post.title}`} loading="lazy" className="h-auto w-full rounded-lg border border-border" />
              </li>
            ))}
          </ul>
        )}
        {post.attachedItinerary && (
          <p className="text-sm">
            Attached itinerary:{" "}
            <Link
              className="text-primary hover:underline"
              href={post.attachedItinerary.isPublic
                ? `/explore/itineraries/${post.attachedItinerary.id}`
                : `/itineraries/${post.attachedItinerary.id}`}
            >
              {post.attachedItinerary.title}
            </Link>
          </p>
        )}
      </article>
    </PageContainer>
  );
}
