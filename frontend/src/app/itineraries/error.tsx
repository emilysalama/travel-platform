"use client";
// Error boundary for /itineraries/**: shows the shared ErrorState with a retry.
import { ErrorState } from "@/components/common/error-state";
import { PageContainer } from "@/components/common/page";

export default function ItinerariesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PageContainer>
      <ErrorState title="Couldn't load this page" error={error} onRetry={reset} />
    </PageContainer>
  );
}