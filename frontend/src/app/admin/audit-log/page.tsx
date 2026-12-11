import type { Metadata } from "next";
import { AdminAuditLogView } from "@/components/admin/admin-audit-log-view";
import type { AuditLogsResponse } from "@/components/admin/audit-types";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Audit log",
};

function single(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

export default async function AdminAuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(single(sp.page) || "1", 10) || 1);
  const action = single(sp.action);
  const targetType = single(sp.targetType);

  let data: AuditLogsResponse;
  try {
    data = await serverFetch<AuditLogsResponse>("/admin/audit-logs", {
      query: {
        page,
        action: action || undefined,
        targetType: targetType || undefined,
      },
    });
  } catch (err) {
    return (
      <>
        <PageHeader
          title="Audit log"
          description="Track administrative actions across accounts, providers, and content moderation."
        />
        <ErrorState title="Could not load audit log" error={err} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Track administrative actions across accounts, providers, and content moderation."
      />
      <AdminAuditLogView
        key={`${page}-${action}-${targetType}`}
        initialData={data}
        initialFilters={{ action, targetType }}
      />
    </>
  );
}