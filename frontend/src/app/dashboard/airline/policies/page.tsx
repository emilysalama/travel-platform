// FLT-08 / FLT-09 airline policies (M2 Halla). Dynamic SSR (PDF section 9): the layout checks the
// airline_moderator role; this server component reads the moderator's airline id from the session
// (GET /auth/me → providerId) and loads the airline's current policies on every request.
// Saving copies the policy to every future Scheduled flight of the airline and to flights created later.
import type { Metadata } from "next";
import { BaggagePolicyForm } from "@/components/airline/baggage-policy-form";
import { CancellationTiersForm } from "@/components/airline/cancellation-tiers-form";
import type { AirlineWithPolicies } from "@/components/airline/flight-types";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page";
import { serverFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Airline policies" };

export default async function AirlinePoliciesPage() {
  const user = await requireUser({ roles: ["airline_moderator"] });
  if (!user.providerId) {
    return (
      <>
        <PageHeader title="Airline policies" />
        <EmptyState
          title="No airline linked to your account"
          description="Ask an admin to link your moderator account to an airline."
        />
      </>
    );
  }
  const airline = await serverFetch<AirlineWithPolicies>(`/airlines/${user.providerId}`);

  return (
    <>
      <PageHeader
        title="Airline policies"
        description={`Extra baggage and cancellation refunds for every ${airline.name} flight. Saving applies the policy to all upcoming scheduled flights and to new flights.`}
      />
      <div className="space-y-10">
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Extra baggage</h2>
          <BaggagePolicyForm
            airlineId={airline.id}
            extraBagPrice={airline.extraBagPrice ?? 0}
            maxExtraBagsPerPassenger={airline.maxExtraBagsPerPassenger ?? 0}
          />
        </section>
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Cancellation refunds</h2>
          <CancellationTiersForm airlineId={airline.id} tiers={airline.cancellationPolicy ?? []} />
        </section>
      </div>
    </>
  );
}
