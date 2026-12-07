import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { RefundStatusCard } from "@/components/payments/refund-status-card";
import type { RefundDetailsResponse } from "@/components/payments/types";
import { Button } from "@/components/ui/button";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

export const metadata: Metadata = {
  title: "Refund Details",
};

export default async function RefundDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let refund: RefundDetailsResponse;
  try {
    refund = await serverFetch<RefundDetailsResponse>(`/refunds/${id}`);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404) notFound();
      if (err.status === 403) redirect("/forbidden");
    }
    return (
      <PageContainer>
        <PageHeader title="Refund Details" />
        <ErrorState title="Could not load refund" error={err} />
      </PageContainer>
    );
  }

  const bookingHref =
    refund.bookingType === "flight"
      ? `/bookings/flights/${refund.bookingId}`
      : `/bookings/hotels/${refund.bookingId}`;

  return (
    <PageContainer>
      <PageHeader
        title="Refund Details"
        description="Track your Stripe refund status."
        actions={
          <Button asChild variant="outline">
            <Link href={bookingHref}>Back to booking</Link>
          </Button>
        }
      />
      <div className="max-w-xl">
        <RefundStatusCard refund={refund} />
      </div>
    </PageContainer>
  );
}
