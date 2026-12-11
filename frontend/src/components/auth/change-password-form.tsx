"use client";
// Change password (ACC-08) and the forced change after a temporary password
// (ACC-07a, ACC-13). The backend keeps this session and logs out the others,
// so the cookies stay valid; only the cached user needs refetching.
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch, applyApiErrors } from "@/lib/api";
import { CURRENT_USER_KEY } from "@/lib/auth/use-current-user";
import { changePasswordSchema, PASSWORD_MESSAGE, type ChangePasswordValues } from "./schemas";

export function ChangePasswordForm({ forced, redirectTo }: { forced: boolean; redirectTo: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setFormError(null);
    try {
      await apiFetch<void>("/auth/change-password", { method: "PATCH", body: { currentPassword, newPassword } });
      setDone(true);
      toast.success("Your password was changed.");
      await queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
      router.replace(redirectTo);
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  const busy = isSubmitting || done;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.currentPassword}>
          <FieldLabel htmlFor="currentPassword">{forced ? "Temporary password" : "Current password"}</FieldLabel>
          <Input
            id="currentPassword"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            {...register("currentPassword")}
          />
          <FieldError errors={[errors.currentPassword]} />
        </Field>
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
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        {!forced && (
          <Button asChild variant="outline" size="lg" className="sm:flex-1">
            <Link href="/account">Cancel</Link>
          </Button>
        )}
        <Button type="submit" size="lg" className="sm:flex-1" disabled={busy}>
          {busy ? "Saving…" : forced ? "Set password and continue" : "Change password"}
        </Button>
      </div>
      {!forced && (
        <p className="text-sm text-muted-foreground">You will stay logged in here; other devices will be logged out.</p>
      )}
    </form>
  );
}
