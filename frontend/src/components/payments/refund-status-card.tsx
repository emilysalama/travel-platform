import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RefundStatusBadge } from "./booking-status-badge";
import { formatMoney } from "./money";
import type { RefundDetailsResponse } from "./types";

const REASON_LABELS: Record<RefundDetailsResponse["reason"], string> = {
  USER_CANCELLATION: "Customer cancellation",
  PROVIDER_CANCELLATION: "Provider cancellation (100% refund)",
};

export function RefundStatusCard({ refund }: { refund: RefundDetailsResponse }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Refund Status</CardTitle>
          <CardDescription>
            {REASON_LABELS[refund.reason] ?? refund.reason}
          </CardDescription>
        </div>
        <RefundStatusBadge status={refund.status} />
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Refund amount</span>
          <span className="font-medium">{formatMoney(refund.amount, refund.currency)}</span>
        </div>
        {refund.stripeRefundId && (
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">Stripe refund ID</span>
            <span className="font-mono text-xs">{refund.stripeRefundId}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-muted-foreground">Last updated</span>
          <span>{new Date(refund.updatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
        </div>
        {refund.failureReason && (
          <p className="pt-2 text-destructive">Failure reason: {refund.failureReason}</p>
        )}
      </CardContent>
    </Card>
  );
}
