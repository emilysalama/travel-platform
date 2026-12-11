import type { Metadata } from "next";
import { PostEditor } from "@/components/blog/post-editor";
import { PageContainer, PageHeader } from "@/components/common/page";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New blog post", robots: { index: false } };

export default async function NewPostPage() {
  await requireUser({ roles: ["user"] });
  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="New blog post" />
      <PostEditor />
    </PageContainer>
  );
}