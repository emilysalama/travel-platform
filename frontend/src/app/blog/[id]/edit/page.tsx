import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/common/loading";
import { notFound } from "next/navigation";
import { PostEditor, type EditablePost } from "@/components/blog/post-editor";
import { PageContainer, PageHeader } from "@/components/common/page";
import { ApiError } from "@/lib/api";
import { serverFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Edit blog post", robots: { index: false } };

export default async function EditPostPage({ params }: PageProps<"/blog/[id]/edit">) {
  await requireUser({ roles: ["user"] });
  const { id } = await params;
  return (
    <Suspense fallback={<PageLoading label="Loading the editor…" />}>
      <EditPostContent id={id} />
    </Suspense>
  );
}

async function EditPostContent({ id }: { id: string }) {
  const post = await serverFetch<EditablePost>(`/blog/my-posts/${encodeURIComponent(id)}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Edit blog post" />
      <PostEditor key={post._id} post={post} />
    </PageContainer>
  );
}