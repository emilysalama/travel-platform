import { ListSkeleton } from "@/components/common/loading";
import { PageContainer } from "@/components/common/page";

export default function BlogPostLoading() {
  return <PageContainer className="max-w-3xl"><ListSkeleton /></PageContainer>;
}