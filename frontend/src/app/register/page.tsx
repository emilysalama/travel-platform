// Registration (ACC-01). Static page.
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { CITY_PHOTOS } from "@/components/home/cities";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <AuthShell
      photo={CITY_PHOTOS.tokyo}
      title="Create an account"
      description="Book flights and hotels, plan itineraries and write about your trips."
    >
      <RegisterForm />
    </AuthShell>
  );
}
