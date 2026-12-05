import { PageContainer } from "@/components/common/page";
import { PageLoading } from "@/components/common/loading";

// Public route, so a loading boundary is safe here. It does not cover the
// guarded /flights/book page (see the (search) route group for the same reason).
export default function FlightDetailsLoading() {
  return (
    <PageContainer>
      <PageLoading label="Loading flight details…" />
    </PageContainer>
  );
}
