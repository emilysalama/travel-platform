import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { BookingStatus, RefundStatus } from "./types";

const BOOKING_STYLES: Record<
  BookingStatus,
  { variant: "default" | "secondary" | "destructive" | "outline"; className?: string }
> = {
  "Pending Payment": {
    variant: "outline",
    className: "border-primary/40 bg-primary/10 text-primary",
  },
  Confirmed: { variant: "default" },
  Completed: { variant: "secondary" },
  Cancelled: { variant: "destructive" },
  Expired: { variant: "outline", className: "text-muted-foreground" },
};

const REFUND_STYLES: Record<
  RefundStatus,
  { variant: "default" | "secondary" | "destructive" | "outline"; className?: string }
> = {
  Pending: {
    variant: "outline",
    className: "border-primary/40 bg-primary/10 text-primary",
  },
  Refunded: { variant: "default" },
  Failed: { variant: "destructive" },
};

export function BookingStatusBadge({
  status,
  className,
}: {
  status: BookingStatus;
  className?: string;
}) {
  const style = BOOKING_STYLES[status] ?? { variant: "outline" as const };
  return (
    <Badge variant={style.variant} className={cn(style.className, className)}>
      {status}
    </Badge>
  );
}

export function RefundStatusBadge({
  status,
  className,
}: {
  status: RefundStatus;
  className?: string;
}) {
  const style = REFUND_STYLES[status] ?? { variant: "outline" as const };
  return (
    <Badge variant={style.variant} className={cn(style.className, className)}>
      {status}
    </Badge>
  );
}
