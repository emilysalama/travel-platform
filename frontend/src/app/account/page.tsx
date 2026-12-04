// Account (M1): profile edit (ACC-09), link to change password (ACC-08) and,
// for registered users, deactivation (ACC-12). Dynamic: the layout guard and
// GET /users/me read the session cookies.
import type { Metadata } from "next";
import Link from "next/link";
import { DeactivateAccount } from "@/components/account/deactivate-account";
import { ProfileForm, type Profile } from "@/components/account/profile-form";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Role } from "@/lib/api";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = { title: "Account" };

const ROLE_LABEL: Record<Role, string> = {
  user: "Registered user",
  admin: "Administrator",
  airline_moderator: "Airline moderator",
  hotel_moderator: "Hotel moderator",
};

export default async function AccountPage() {
  let profile: Profile;
  try {
    profile = await serverFetch<Profile>("/users/me");
  } catch (error) {
    return (
      <PageContainer className="max-w-3xl">
        <PageHeader title="Account" />
        <ErrorState title="Could not load your account" error={error} />
      </PageContainer>
    );
  }

  const memberSince = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <PageContainer className="max-w-3xl space-y-6">
      <PageHeader title="Account" description="Manage your profile and sign-in details." />

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Your name, phone number and the currency you prefer to see prices in.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sign-in and security</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="break-all">{profile.email}</dd>
            <dt className="text-muted-foreground">Account type</dt>
            <dd>{ROLE_LABEL[profile.role] ?? profile.role}</dd>
            {memberSince && (
              <>
                <dt className="text-muted-foreground">Member since</dt>
                <dd>{memberSince}</dd>
              </>
            )}
          </dl>
          <Button asChild variant="outline">
            <Link href="/change-password">Change password</Link>
          </Button>
        </CardContent>
      </Card>

      {profile.role === "user" && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle>Deactivate account</CardTitle>
            <CardDescription>
              You will be logged out everywhere and won&apos;t be able to log in again. You can&apos;t deactivate
              while you have upcoming confirmed bookings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DeactivateAccount />
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
