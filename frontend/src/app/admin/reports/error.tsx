"use client";

import { ErrorState } from "@/components/common/error-state";
import { PageContainer } from "@/components/common/page";

export default function ReportsError({ reset }: { reset: () => void }) {
  return <PageContainer><ErrorState title="Could not load reports" onRetry={reset} /></PageContainer>;
}