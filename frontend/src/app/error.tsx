"use client";
// Catches unexpected errors in any page (GEN-16) and offers a retry.
import { PageContainer } from "@/components/common/page";
import { ErrorState } from "@/components/common/error-state";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PageContainer>
      <ErrorState error={error} onRetry={reset} />
    </PageContainer>
  );
}
