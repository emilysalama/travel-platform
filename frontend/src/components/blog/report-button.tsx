"use client";

import { useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiFetch } from "@/lib/api";
import type { components } from "@/lib/api/schema";
import { loginUrl } from "@/lib/auth/routes";
import { useCurrentUser } from "@/lib/auth/use-current-user";

type ReportRequest = components["schemas"]["CreateReportDto"];

export interface ReportButtonProps {
  targetType: ReportRequest["targetType"];
  targetId: string;
  authorId?: string;
}

const MAX_REASON_LENGTH = 1000;

function subscribeToHash(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

export function ReportButton({ targetType, targetId, authorId }: ReportButtonProps) {
  const reasonId = useId();
  const reportId = `report-${targetType}-${targetId}`;
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash, () => "");
  const { data: user, isPending, error: sessionError } = useCurrentUser();
  const [open, setOpen] = useState<boolean | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reported, setReported] = useState(false);

  function signIn() {
    const { pathname, search } = window.location;
    window.location.assign(loginUrl(`${pathname}${search}#${reportId}`));
  }

  function changeOpen(next: boolean) {
    if (submitting) return;
    setOpen(next);
    if (!next) {
      setReason("");
      setReasonError("");
      setError("");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmed = reason.trim();
    setError("");
    if (!trimmed || trimmed.length > MAX_REASON_LENGTH) {
      setReasonError("Enter a reason between 1 and 1,000 characters.");
      return;
    }
    setReasonError("");
    setSubmitting(true);
    try {
      const body: ReportRequest = { targetType, targetId, reason: trimmed };
      await apiFetch("/reports", { method: "POST", body });
      setReported(true);
      setOpen(false);
      toast.success("Report submitted.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        signIn();
      } else if (cause instanceof ApiError && cause.status === 409) {
        setReported(true);
        setOpen(false);
        toast.info("You’ve already reported this item.");
      } else if (cause instanceof ApiError && cause.fieldErrors.reason) {
        setReasonError(cause.fieldErrors.reason);
      } else {
        setError(cause instanceof Error ? cause.message : "Could not submit the report. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (authorId && (isPending || user?.id === authorId)) return null;

  return (
    <Dialog open={open ?? (hash === `#${reportId}` && Boolean(user))} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isPending || reported}
          onClick={(event) => {
            if (user || sessionError) return;
            event.preventDefault();
            signIn();
          }}
        >
          {reported ? "Reported" : "Report"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report this {targetType}</DialogTitle>
          <DialogDescription>Tell the moderation team why you’re reporting this item.</DialogDescription>
        </DialogHeader>
        {sessionError && !user ? (
          <FormAlert message="Could not check your sign-in status. Try again." />
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor={reasonId}>Reason</Label>
              <Textarea
                id={reasonId}
                value={reason}
                maxLength={MAX_REASON_LENGTH}
                disabled={submitting}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? `${reasonId}-error` : undefined}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReasonError("");
                }}
              />
              {reasonError && <p id={`${reasonId}-error`} role="alert" className="text-sm text-destructive">{reasonError}</p>}
            </div>
            <FormAlert message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={submitting} onClick={() => changeOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit report"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
