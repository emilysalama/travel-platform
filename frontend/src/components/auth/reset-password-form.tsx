"use client";
// Reset password with the emailed link (ACC-07, bonus). The backend logs out every
// session and clears this browser's cookies, so the user logs in again afterwards.
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch, applyApiErrors } from "@/lib/api";
import { CURRENT_USER_KEY } from "@/lib/auth/use-current-user";
import { PASSWORD_MESSAGE, resetPasswordSchema, type ResetPasswordValues } from "./schemas";

const linkClass = "font-medium text-primary underline-offset-4 hover:underline";

export function ResetPasswordForm() {
  const token = useSearchParams().get("token")?.trim() ?? "";
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setFormError(null);
    try {
      await apiFetch<void>("/auth/reset-password", { method: "POST", body: { token, newPassword }, noRefresh: true });
      setDone(true);
      queryClient.setQueryData(CURRENT_USER_KEY, null);
      // Full page load so the header drops any old session.
      window.location.replace("/login?reset=1");
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  if (!token) {
    return (
      <div className="space-y-6">
        <FormAlert message="This reset link is incomplete. Open the link from your email again, or request a new one." />
        <Button asChild size="lg" className="w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  const busy = isSubmitting || done;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.newPassword}>
          <FieldLabel htmlFor="newPassword">New password</FieldLabel>
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errors.newPassword}
            {...register("newPassword")}
          />
          {errors.newPassword ? (
            <FieldError errors={[errors.newPassword]} />
          ) : (
            <FieldDescription>{PASSWORD_MESSAGE}</FieldDescription>
          )}
        </Field>
        <Field data-invalid={!!errors.confirmPassword}>
          <FieldLabel htmlFor="confirmPassword">Confirm new password</FieldLabel>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errors.confirmPassword}
            {...register("confirmPassword")}
          />
          <FieldError errors={[errors.confirmPassword]} />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Saving…" : "Reset password"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Link expired?{" "}
        <Link href="/forgot-password" className={linkClass}>
          Request a new one
        </Link>
      </p>
    </form>
  );
}
