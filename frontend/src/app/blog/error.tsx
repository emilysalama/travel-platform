"use client";

import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";

export default function BlogError({ reset }: { reset: () => void }) {
  return (
    <PageContainer>
      <PageHeader title="Travel blog" />
      <ErrorState title="Could not load the blog" onRetry={reset} />
    </PageContainer>
  );
}