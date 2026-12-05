"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { formatMoney, PLATFORM_CURRENCY } from "./money";

export interface RefundPreviewData {
  refundPercentage: number;
  refundAmount: number;
  currency?: string;
}

interface RefundPreviewDialogProps {
  title?: React.ReactNode;
  bookingReference?: string;
  refundPercentage?: number;
  refundAmount?: number;
  currency?: string;
  loadPreview?: () => Promise<RefundPreviewData>;
  onConfirm: () => unknown | Promise<unknown>;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function RefundPreviewDialog({
  title,
  bookingReference,
  refundPercentage,
  refundAmount,
  currency = PLATFORM_CURRENCY,
  loadPreview,
  onConfirm,
  trigger,
  open: openProp,
  onOpenChange,
}: RefundPreviewDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<RefundPreviewData | null>(null);

  const open = openProp ?? internalOpen;
  const handleOpenChange = (next: boolean) => {
    setInternalOpen(next);
    if (!next) {
      setLoaded(null);
      setPreviewError(null);
    }
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open || !loadPreview || loaded || previewError) return;
    let cancelled = false;
    loadPreview()
      .then((data) => {
        if (!cancelled) setLoaded(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setPreviewError(err instanceof Error ? err.message : "Could not calculate refund.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, loadPreview, loaded, previewError]);

  const loading = Boolean(open && loadPreview && !loaded && !previewError);
  const effectivePercentage = loaded?.refundPercentage ?? refundPercentage ?? 0;
  const effectiveAmount = loaded?.refundAmount ?? refundAmount ?? 0;
  const effectiveCurrency = loaded?.currency ?? currency;

  const description = loading ? (
    <span className="inline-flex items-center gap-2">
      <Spinner />
      Calculating refund based on cancellation policy…
    </span>
  ) : previewError ? (
    <span className="text-destructive">{previewError}</span>
  ) : (
    <>
      Based on the provider&apos;s cancellation policy, you will receive a{" "}
      <span className="font-medium text-foreground">{effectivePercentage}% refund</span> (
      <span className="font-medium text-foreground">
        {formatMoney(effectiveAmount, effectiveCurrency)}
      </span>
      ). This action cannot be undone.
    </>
  );

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={handleOpenChange}
      trigger={trigger}
      title={
        title ??
        (bookingReference ? `Cancel booking ${bookingReference}?` : "Cancel this booking?")
      }
      description={description}
      confirmLabel="Confirm cancellation"
      destructive
      onConfirm={onConfirm}
    />
  );
}
