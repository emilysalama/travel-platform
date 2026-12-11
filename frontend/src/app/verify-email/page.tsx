// Email verification landing page (ACC-02). Static page; reads ?token= on the client.
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyEmailClient } from "@/components/auth/verify-email-client";

export const metadata: Metadata = { title: "Verify email", robots: { index: false, follow: false } };

export default function VerifyEmailPage() {
  return (
    <AuthShell
      title="Email verification"
      description="Confirm your email address so you can book flights and hotels."
    >
      <Suspense>
        <VerifyEmailClient />
      </Suspense>
    </AuthShell>
  );
}
