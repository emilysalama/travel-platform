import { PageLoading } from "@/components/common/loading";
import { PageContainer } from "@/components/common/page";

export default function AuthorLoading() {
  return <PageContainer><PageLoading label="Loading author…" /></PageContainer>;
}