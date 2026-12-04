// Change password (ACC-08) and the forced change after a temporary password
// (ACC-07a, ACC-13). Dynamic: requireUser reads the session. requireUser does not
// redirect this path when mustChangePassword is set.
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { CITY_PHOTOS } from "@/components/home/cities";
import { ROLE_HOME } from "@/lib/auth/routes";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const user = await requireUser();
  const forced = user.mustChangePassword;

  return (
    <AuthShell
      photo={CITY_PHOTOS.frankfurt}
      title={forced ? "Set a new password" : "Change password"}
      description={
        forced
          ? "Your account is using a temporary password. Choose a new one to continue."
          : "Enter your current password, then choose a new one."
      }
    >
      <ChangePasswordForm forced={forced} redirectTo={ROLE_HOME[user.role]} />
    </AuthShell>
  );
}
