// Login (ACC-04, ACC-05). Static page: the form reads ?next= on the client.
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" description="Log in to book trips and manage your itineraries.">
      {/* useSearchParams needs a Suspense boundary on a static page */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
