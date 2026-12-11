import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/common/loading";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = { title: "My posts", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

type PostSummary = {
  _id: string;
  title: string;
  status: "Draft" | "Published";
  createdAt: string;
  likeCount: number;
  commentCount: number;
  isHidden?: boolean;
};

export default async function MyPosts({ searchParams }: PageProps<"/blog/mine">) {
  await requireUser({ roles: ["user"] });
  const pageParam = Number((await searchParams).page);
  const page = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  return (
    <Suspense fallback={<PageLoading label="Loading your posts…" />}>
      <MyPostsList page={page} />
    </Suspense>
  );
}

async function MyPostsList({ page }: { page: number }) {
  const { data, meta } = await serverFetch<{
    data: PostSummary[];
    meta: { page: number; totalPages: number };
  }>("/blog/my-posts", { query: { page } });

  return (
    <PageContainer>
      <PageHeader title="My posts" actions={<Button asChild><Link href="/blog/new">New post</Link></Button>} />
      {data.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {data.map((post) => (
            <li key={post._id}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    <Link href={`/blog/${post._id}`} className="hover:underline">{post.title}</Link>
                  </CardTitle>
                  <div className="flex gap-2">
                    <Badge variant="secondary">{post.status}</Badge>
                    {post.isHidden && <Badge variant="outline">Hidden</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    <time dateTime={post.createdAt}>{dateFormat.format(new Date(post.createdAt))}</time>
                    {" · "}{post.likeCount} likes · {post.commentCount} comments
                  </p>
                  <Button asChild variant="outline"><Link href={`/blog/${post._id}/edit`}>Edit post</Link></Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={page > 1 ? "No posts on this page" : "No posts yet"}
          action={page > 1 ? <Button asChild variant="outline"><Link href="/blog/mine">Back to first page</Link></Button> : undefined} />
      )}
      <PaginationBar page={meta.page} totalPages={meta.totalPages} />
    </PageContainer>
  );
}