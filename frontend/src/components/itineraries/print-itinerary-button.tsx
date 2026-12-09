"use client";

import { PrinterIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import "./print-itinerary.css";

/**
 * ITN-28: triggers the browser's Print / Save as PDF dialog for the itinerary view.
 * Importing print-itinerary.css hides site chrome (header/footer) while printing
 * without modifying shared layout or global CSS files.
 */
export function PrintItineraryButton() {
  return (
    <Button
      type="button"
      variant="outline"
      className="print:hidden"
      onClick={() => window.print()}
    >
      <PrinterIcon className="mr-2 size-4" />
      Print / Save as PDF
    </Button>
  );
}
