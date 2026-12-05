"use client";
// FLT-29 / ACC-11 passenger list CSV (Member 2, Halla). GET /api/flights/:id/bookings/export goes
// through the frontend's /api proxy, so the httpOnly auth cookies are sent; the CSV text is then
// saved as a file in the browser.
import { DownloadIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";

export function ExportPassengersButton({ flightId, flightNumber }: { flightId: string; flightNumber: string }) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const csv = await apiFetch<string>(`/flights/${flightId}/bookings/export`);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `flight-${flightNumber.replace(/\s+/g, "")}-passengers.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export the passenger list.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="outline" onClick={download} disabled={busy}>
      <DownloadIcon />
      {busy ? "Preparing…" : "Export passengers (CSV)"}
    </Button>
  );
}
