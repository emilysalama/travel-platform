// FLT-01 / GEN-08 airline profile (M2 Halla). Dynamic SSR (PDF section 9): the layout checks the
// airline_moderator role; this server component reads the moderator's airline id from the session
// (GET /auth/me → providerId) and loads the airline fresh on every request. The form is a client component.
import type { Metadata } from "next";
import { AirlineLogoUpload } from "@/components/airline/airline-logo-upload";
import { AirlineProfileForm } from "@/components/airline/airline-profile-form";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page";
import { serverFetch } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Airline profile" };

type Airline = components["schemas"]["PublicAirlineResponseDto"];

export default async function AirlineProfilePage() {
  const user = await requireUser({ roles: ["airline_moderator"] });
  if (!user.providerId) {
    return (
      <>
        <PageHeader title="Airline profile" />
        <EmptyState
          title="No airline linked to your account"
          description="Ask an admin to link your moderator account to an airline."
        />
      </>
    );
  }
  const airline = await serverFetch<Airline>(`/airlines/${user.providerId}`);

  return (
    <>
      <PageHeader title="Airline profile" description="Your airline's name, code and logo as travellers see them." />
      <div className="grid gap-10 lg:grid-cols-[1fr_auto]">
        <AirlineProfileForm name={airline.name} code={airline.code} />

        <section className="space-y-3 lg:w-80" aria-labelledby="logo-heading">
          <h2 id="logo-heading" className="text-lg font-semibold">
            Logo
          </h2>
          {airline.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded images are served by the backend through /api
            <img
              src={airline.logo}
              alt={`${airline.name} logo`}
              className="size-32 rounded-lg border border-border bg-card object-contain p-2"
            />
          ) : (
            <p className="text-sm text-muted-foreground">No logo yet.</p>
          )}
          {/* PATCH /api/airlines/me/logo, not the shared ImageUploader: that one only stores a
              file at /api/uploads/images, and nothing can then attach it to the airline. */}
          <AirlineLogoUpload hasLogo={!!airline.logo} />
        </section>
      </div>
    </>
  );
}
