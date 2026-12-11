"use client";
// Delete button for one itinerary, with the shared confirmation (GEN-03).
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";

export function DeleteItineraryButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();

  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" size="sm">
          Delete
        </Button>
      }
      title="Delete this itinerary?"
      description={`"${title}" and all its days, activities and budget entries will be deleted. This can't be undone.`}
      confirmLabel="Delete itinerary"
      destructive
      onConfirm={async () => {
        // If this throws, ConfirmDialog shows the error and stays open.
        await apiFetch(`/itineraries/${id}`, { method: "DELETE" });
        toast.success("Itinerary deleted");
        router.refresh(); // re-runs the server page so the list updates
      }}
    />
  );
}