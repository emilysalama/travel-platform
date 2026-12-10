// Reset password with the emailed link (ACC-07, bonus). Static page; reads ?token= on the client.
// noindex: the URL carries a one-time token.
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" description="The link from your email works once and expires after 30 minutes.">
      {/* useSearchParams needs a Suspense boundary on a static page */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
