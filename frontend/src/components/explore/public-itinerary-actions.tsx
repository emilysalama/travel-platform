"use client";

import Link from "next/link";
import { PencilIcon } from "lucide-react";
import { ReportButton } from "@/components/blog/report-button";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { CloneItineraryButton } from "./clone-itinerary-button";

export function PublicItineraryActions({
  itineraryId,
  authorId,
}: {
  itineraryId: string;
  authorId: string;
}) {
  const { data: user, isPending } = useCurrentUser();
  const isOwner = Boolean(!isPending && user && user.id === authorId);

  if (isOwner) {
    return (
      <Button asChild size="sm">
        <Link href={`/itineraries/${itineraryId}/edit`}>
          <PencilIcon className="size-4" />
          Edit itinerary
        </Link>
      </Button>
    );
  }

  return (
    <>
      <CloneItineraryButton itineraryId={itineraryId} />
      <ReportButton targetType="itinerary" targetId={itineraryId} />
    </>
  );
}