"use client";

// The backend returns e-ticket data as JSON (FLT-23). This page renders it as
// a printable document, so the browser's "Save as PDF" downloads the ticket.
import { PrinterIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ETicketPrintButton() {
  return (
    <Button type="button" onClick={() => window.print()} className="print:hidden">
      <PrinterIcon className="mr-2 size-4" />
      Print / Save as PDF
    </Button>
  );
}
