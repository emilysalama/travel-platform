"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, apiFetch } from "@/lib/api";
import { loginUrl } from "@/lib/auth/routes";
import { useCurrentUser } from "@/lib/auth/use-current-user";

export function CloneItineraryButton({ itineraryId }: { itineraryId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, isPending } = useCurrentUser();
  const [cloning, setCloning] = useState(false);

  async function handleClone() {
    if (cloning) return;
    if (!user) {
      router.push(loginUrl(pathname));
      return;
    }

    setCloning(true);
    try {
      const cloned = await apiFetch<{ _id?: string; id?: string }>(
        `/itineraries/${itineraryId}/clone`,
        { method: "POST", body: {} },
      );
      const newId = cloned._id ?? cloned.id;
      toast.success("Itinerary cloned to your private trips!");
      if (newId) {
        router.push(`/itineraries/${newId}`);
      } else {
        router.push("/itineraries");
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(loginUrl(pathname));
        return;
      }
      toast.error(err instanceof Error ? err.message : "Could not clone itinerary.");
    } finally {
      setCloning(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      disabled={isPending || cloning}
      onClick={handleClone}
    >
      {cloning ? <Spinner /> : <CopyIcon className="size-4" />}
      Clone itinerary
    </Button>
  );
}