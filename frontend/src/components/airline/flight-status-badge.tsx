// FLT-30 flight status badge (Member 2, Halla): Scheduled / Cancelled / Departed.
import { Badge } from "@/components/ui/badge";
import type { FlightStatus } from "./flight-types";

const VARIANT: Record<FlightStatus, "default" | "destructive" | "secondary"> = {
  Scheduled: "default",
  Cancelled: "destructive",
  Departed: "secondary",
};

export function FlightStatusBadge({ status }: { status: FlightStatus }) {
  return <Badge variant={VARIANT[status]}>{status}</Badge>;
}
