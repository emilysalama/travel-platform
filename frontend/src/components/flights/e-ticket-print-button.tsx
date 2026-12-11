"use client";

// Prints the e-ticket page. The PDF file itself is downloaded from the backend
// (GET /api/flight-bookings/:id/e-ticket/pdf, FLT-23).
import { PrinterIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ETicketPrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} className="print:hidden">
      <PrinterIcon className="mr-2 size-4" />
      Print
    </Button>
  );
}
