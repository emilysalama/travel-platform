"use client";
// Public/private switch for an itinerary (ITN-20): PATCH /itineraries/:id { isPublic }.
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api";

export function VisibilityToggle({ itineraryId, isPublic }: { itineraryId: string; isPublic: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [checked, setChecked] = useState(isPublic);
  const [saving, setSaving] = useState(false);

  async function change(next: boolean) {
    setChecked(next);
    setSaving(true);
    try {
      await apiFetch(`/itineraries/${itineraryId}`, { method: "PATCH", body: { isPublic: next } });
      toast.success(next ? "Itinerary is now public" : "Itinerary is now private");
      router.refresh();
    } catch (error) {
      // Put the switch back so it always matches what is saved
      setChecked(!next);
      toast.error(error instanceof Error ? error.message : "Could not change the visibility.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Visibility</CardTitle>
        <CardDescription>
          {checked
            ? "Public: other travellers can find this itinerary, view it and copy it."
            : "Private: only you can see this itinerary."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-3">
          <Switch id={`${uid}-public`} checked={checked} onCheckedChange={change} disabled={saving} />
          <div className="space-y-0.5">
            <FieldLabel htmlFor={`${uid}-public`}>Make this itinerary public</FieldLabel>
            <FieldDescription>{saving ? "Saving…" : "You can change this at any time."}</FieldDescription>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}