"use client";

import { ErrorState } from "@/components/common/error-state";
import { PageContainer } from "@/components/common/page";

export default function AuthorError({ reset }: { reset: () => void }) {
  return <PageContainer><ErrorState title="Could not load this author" onRetry={reset} /></PageContainer>;
}