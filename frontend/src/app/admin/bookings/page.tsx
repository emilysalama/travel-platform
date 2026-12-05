import type { Metadata } from "next";
import { AdminBookingsView } from "@/components/admin/admin-bookings-view";
import type { AdminBookingsResponse } from "@/components/admin/bookings-types";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "All Bookings",
};

function single(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(single(sp.page) || "1", 10) || 1);
  const type = single(sp.type);
  const status = single(sp.status);
  const from = single(sp.from);
  const to = single(sp.to);

  let data: AdminBookingsResponse;
  try {
    data = await serverFetch<AdminBookingsResponse>("/admin/bookings", {
      query: {
        page,
        type: type || undefined,
        status: status || undefined,
        from: from || undefined,
        to: to || undefined,
      },
    });
  } catch (err) {
    return (
      <>
        <PageHeader
          title="All Bookings"
          description="Read-only inspection of all platform flight and hotel bookings."
        />
        <ErrorState title="Could not load bookings" error={err} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="All Bookings"
        description="Read-only inspection of all platform flight and hotel bookings."
      />
      <AdminBookingsView
        key={`${page}-${type}-${status}-${from}-${to}`}
        initialData={data}
        initialFilters={{ type, status, from, to }}
      />
    </>
  );
}
