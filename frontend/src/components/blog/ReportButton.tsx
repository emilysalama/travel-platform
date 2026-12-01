"use client";

import type { components } from "../../lib/api/schema";

export interface ReportButtonProps {
  targetType: components["schemas"]["CreateReportDto"]["targetType"];
  targetId: string;
}

export function ReportButton(_props: ReportButtonProps) {
  // Placeholder until the report dialog is implemented.
  return null;
}
