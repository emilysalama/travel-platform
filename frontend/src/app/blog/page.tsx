import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { ListSkeleton } from "@/components/common/loading";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { publicFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Travel blog",
  description: "Browse travel stories and find posts by title, tag, or author.",
};

type SearchParams = Record<string, string | string[] | undefined>;
type Filters = { keyword?: string; tag?: string };
type BlogPost = {
  _id: string;
  title: string;
  author: { _id: string; name: string } | null;
  createdAt: string;
  tags: string[];
  excerpt?: string;
};
type BlogPage = {
  data: BlogPost[];
  meta: { page: number; total: number; totalPages: number };
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

function first(value: SearchParams[string]) {
  return Array.isArray(value) ? value[0] : value;
}

function blogHref({ keyword, tag }: Filters) {
  const params = new URLSearchParams();
  if (keyword) params.set("keyword", keyword);
  if (tag) params.set("tag", tag);
  return params.size ? `/blog?${params}` : "/blog";
}

export default async function BlogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const keyword = first(params.keyword)?.trim().slice(0, 100) || undefined;
  const tag = first(params.tag)?.trim().slice(0, 30) || undefined;
  const requestedPage = Number(first(params.page));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  return (
    <PageContainer>
      <PageHeader title="Travel blog" actions={<Button asChild><Link href="/blog/new">Write a post</Link></Button>} />
      <form action="/blog" className="mb-6 flex flex-wrap items-end gap-2">
        <div className="w-full space-y-2 sm:max-w-sm">
          <Label htmlFor="blog-keyword">Search by title, tag, or author</Label>
          <Input key={keyword} id="blog-keyword" name="keyword" type="search" defaultValue={keyword} maxLength={100} />
        </div>
        {tag && <input type="hidden" name="tag" value={tag} />}
        <Button type="submit">Search</Button>
        {keyword && <Button asChild variant="outline"><Link href={blogHref({ tag })}>Clear search</Link></Button>}
      </form>
      {tag && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Badge>Tag: {tag}</Badge>
          <Button asChild variant="ghost" size="sm">
            <Link href={blogHref({ keyword })}>Clear tag</Link>
          </Button>
        </div>
      )}
      <Suspense key={JSON.stringify([keyword, tag, page])} fallback={<ListSkeleton />}>
        <PostList keyword={keyword} tag={tag} page={page} />
      </Suspense>
    </PageContainer>
  );
}

async function PostList({ keyword, tag, page }: Filters & { page: number }) {
  const { data, meta } = await publicFetch<BlogPage>("/blog/posts", {
    query: { keyword, tag, page },
    revalidate: 0,
  });

  if (!data.length) {
    const filtered = Boolean(keyword || tag);
    return (
      <EmptyState
        title={meta.total ? "No posts on this page" : filtered ? "No matching posts" : "No published posts yet"}
        description={filtered && !meta.total ? "Try another search or clear your filters." : undefined}
        action={(filtered || meta.total > 0) && (
          <Button asChild variant="outline">
            <Link href={meta.total ? blogHref({ keyword, tag }) : "/blog"}>
              {meta.total ? "Back to first page" : "Clear filters"}
            </Link>
          </Button>
        )}
      />
    );
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2">
        {data.map((post) => (
          <li key={post._id}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>
                  <Link href={`/blog/${post._id}`} className="text-primary hover:underline">
                    {post.title}
                  </Link>
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {post.author?.name ?? "Unknown author"} · <time dateTime={post.createdAt}>{dateFormat.format(new Date(post.createdAt))}</time>
                </p>
              </CardHeader>
              {(post.excerpt || post.tags.length > 0) && (
                <CardContent className="space-y-3">
                  {post.excerpt && <p className="text-sm text-muted-foreground">{post.excerpt}</p>}
                  <ul className="flex flex-wrap gap-2" aria-label="Tags">
                    {[...new Set(post.tags)].map((postTag) => (
                      <li key={postTag}>
                        <Badge asChild variant={tag?.toLowerCase() === postTag.toLowerCase() ? "default" : "secondary"}>
                          <Link href={blogHref({ keyword, tag: postTag })}>{postTag}</Link>
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              )}
            </Card>
          </li>
        ))}
      </ul>
      <PaginationBar page={meta.page} totalPages={meta.totalPages} />
    </>
  );
}