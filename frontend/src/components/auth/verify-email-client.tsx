"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, MailCheck, XCircle } from "lucide-react";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth/use-current-user";

type VerifyResponse = { verified: boolean; alreadyVerified?: boolean; message?: string };

// One request per token, shared by every render (React runs effects twice in dev).
const verifyRequests = new Map<string, Promise<VerifyResponse>>();
function verifyOnce(token: string): Promise<VerifyResponse> {
  let request = verifyRequests.get(token);
  if (!request) {
    request = apiFetch<VerifyResponse>(
      `/auth/verify-email?token=${encodeURIComponent(token)}`,
      { noRefresh: true },
    );
    verifyRequests.set(token, request);
  }
  return request;
}

type VerifyOutcome =
  | { token: string; status: "verified"; message: string }
  | { token: string; status: "error"; message: string };

export function VerifyEmailClient() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  // Buttons depend on whether someone is logged in (logged-in users skip the login page).
  const { data: user, isPending: checkingUser } = useCurrentUser();

  const [outcome, setOutcome] = useState<VerifyOutcome | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    verifyOnce(token)
      .then((res) => {
        if (cancelled) return;
        setOutcome({
          token,
          status: "verified",
          message:
            res.message ||
            "Your email address is verified. You can now book flights and hotels.",
        });
      })
      .catch((error) => {
        if (cancelled) return;
        const message =
          error instanceof ApiError
            ? error.message
            : "This verification link is invalid or has expired.";
        setOutcome({ token, status: "error", message });
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const state = !token
    ? ({ status: "idle" } as const)
    : outcome && outcome.token === token
      ? outcome
      : ({ status: "loading" } as const);

  async function handleResend() {
    setResending(true);
    setResendMessage(null);
    setResendError(null);
    try {
      const res = await apiFetch<{ sent: boolean; message?: string }>(
        "/auth/resend-verification",
        { method: "POST" },
      );
      setResendMessage(
        res.message || "Verification email sent. Please check your inbox.",
      );
    } catch (error) {
      setResendError(
        error instanceof ApiError
          ? error.status === 401
            ? "Please log in first to request a new verification email."
            : error.message
          : "Could not resend verification email.",
      );
    } finally {
      setResending(false);
    }
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-4 rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Verifying your email address…</p>
        <p>Please wait a moment while we confirm your link.</p>
      </div>
    );
  }

  if (state.status === "verified") {
    return (
      <div className="space-y-5 rounded-xl border bg-card p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <p className="font-medium text-foreground">Email verified</p>
            <p className="text-sm text-muted-foreground">{state.message}</p>
          </div>
        </div>
        {!checkingUser && (
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              {user ? <Link href="/">Go to the home page</Link> : <Link href="/login">Continue to log in</Link>}
            </Button>
            <Button asChild variant="outline">
              <Link href="/flights">Browse flights</Link>
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-xl border bg-card p-6">
      {state.status === "error" ? (
        <div className="flex items-start gap-3">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div className="space-y-1">
            <p className="font-medium text-foreground">Verification failed</p>
            <p className="text-sm text-muted-foreground">{state.message}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <p className="font-medium text-foreground">Verify your email</p>
            <p className="text-sm text-muted-foreground">
              Open the verification link sent to your inbox, or request a fresh link while signed in.
            </p>
          </div>
        </div>
      )}

      {resendMessage ? (
        <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-foreground">
          {resendMessage}
        </p>
      ) : null}
      <FormAlert message={resendError} />

      {!checkingUser && (
        <div className="flex flex-wrap gap-3">
          {user ? (
            <>
              <Button type="button" onClick={handleResend} disabled={resending}>
                {resending ? "Sending…" : "Resend verification email"}
              </Button>
              <Button asChild variant="outline">
                <Link href="/">Go to the home page</Link>
              </Button>
            </>
          ) : (
            <Button asChild>
              <Link href={`/login?next=${encodeURIComponent("/verify-email")}`}>Log in to request a new link</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
