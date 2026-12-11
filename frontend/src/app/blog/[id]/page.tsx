import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ReportButton } from "@/components/blog/report-button";
import { PostDiscussion, type PostComment } from "@/components/blog/post-discussion";
import { PageContainer } from "@/components/common/page";
import { ItineraryCard } from "@/components/itineraries/itinerary-card";
import { Badge } from "@/components/ui/badge";
import { ApiError } from "@/lib/api";
import { publicFetch } from "@/lib/api/server";

type Author = { _id?: string; name: string };
type AttachedItinerary = {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  isPublic: boolean;
};
type Post = {
  title: string;
  author: Author;
  createdAt: string;
  body: string;
  tags: string[];
  images: string[];
  attachedItinerary?: AttachedItinerary | null;
  likeCount: number;
  comments: PostComment[];
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

async function readPost(id: string) {
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  try {
    return await publicFetch<Post>(`/blog/posts/${id}`, { revalidate });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: PageProps<"/blog/[id]">): Promise<Metadata> {
  const post = await readPost((await params).id);
  return { title: post.title, description: post.body.replace(/\s+/g, " ").trim().slice(0, 160) };
}

function AuthorName({ author }: { author: Author }) {
  return author._id ? (
    <Link className="text-primary hover:underline" href={`/blog/authors/${author._id}`}>{author.name}</Link>
  ) : author.name;
}

function BlogDate({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}

export default async function BlogPostPage({ params }: PageProps<"/blog/[id]">) {
  const { id } = await params;
  const post = await readPost(id);
  return (
    <PageContainer className="max-w-3xl">
      <Link href="/blog" className="text-sm text-primary hover:underline">Back to blog</Link>
      <article className="mt-4 space-y-6">
        <header className="space-y-3">
          <h1 className="text-3xl font-medium sm:text-4xl">{post.title}</h1>
          <p className="text-sm text-muted-foreground">
            <AuthorName author={post.author} /> · <BlogDate value={post.createdAt} />
          </p>
          {post.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {[...new Set(post.tags)].map((tag) => (
                <li key={tag}>
                  <Badge asChild variant="secondary">
                    <Link href={`/blog?${new URLSearchParams({ tag })}`}>{tag}</Link>
                  </Badge>
                </li>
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
          <section aria-label="Attached itinerary" className="space-y-2">
            <h2 className="text-lg font-medium">Attached itinerary</h2>
            <ItineraryCard
              href={
                post.attachedItinerary.isPublic
                  ? `/explore/itineraries/${post.attachedItinerary.id}`
                  : `/itineraries/${post.attachedItinerary.id}`
              }
              itinerary={{
                id: post.attachedItinerary.id,
                title: post.attachedItinerary.title,
                countries: post.attachedItinerary.countries,
                startDate: post.attachedItinerary.startDate,
              }}
            />
          </section>
        )}
        <ReportButton targetType="post" targetId={id} authorId={post.author._id} />
      </article>
      <PostDiscussion key={id} postId={id} initialComments={post.comments} initialLikeCount={post.likeCount} />
    </PageContainer>
  );
}