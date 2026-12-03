import { PageContainer } from "@/components/common/page";
import { PageLoading } from "@/components/common/loading";

export default function FlightsLoading() {
  return (
    <PageContainer>
      <PageLoading label="Searching flights…" />
    </PageContainer>
  );
}
