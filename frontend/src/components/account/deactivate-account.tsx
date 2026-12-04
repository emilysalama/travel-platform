"use client";
// Deactivate my account (ACC-12): DELETE /users/me with the password.
// 400 -> wrong password (on the field); 409 -> upcoming confirmed bookings.
// On success the backend clears the cookies; we clear the cached user and go home.
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/common/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, apiFetch, applyApiErrors } from "@/lib/api";
import { CURRENT_USER_KEY } from "@/lib/auth/use-current-user";

const schema = z.object({
  password: z.string().min(1, "Password is required to confirm").max(72, "Use at most 72 characters."),
});
type Values = z.infer<typeof schema>;

export function DeactivateAccount() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<{ message: string; detail?: string } | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: "" } });

  const busy = isSubmitting || done;

  function onOpenChange(value: boolean) {
    if (busy) return;
    setOpen(value);
    if (!value) {
      reset();
      setFormError(null);
      setBlocked(null);
    }
  }

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    setBlocked(null);
    try {
      await apiFetch<void>("/users/me", { method: "DELETE", body: { password } });
      setDone(true);
      queryClient.clear();
      queryClient.setQueryData(CURRENT_USER_KEY, null);
      toast.success("Your account was deactivated.");
      router.push("/");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setBlocked({ message: error.message, detail: error.fieldErrors.bookings });
        return;
      }
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="destructive">Deactivate account</Button>
      </DialogTrigger>
      <DialogContent showCloseButton={!busy} className="sm:max-w-md">
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Deactivate your account?</DialogTitle>
            <DialogDescription>
              You will be logged out on every device and won&apos;t be able to log in again. Enter your password to
              confirm.
            </DialogDescription>
          </DialogHeader>

          {blocked && (
            <Alert variant="destructive">
              <AlertTitle>{blocked.message}</AlertTitle>
              <AlertDescription>
                {blocked.detail && <p>{blocked.detail}.</p>}
                <Link href="/bookings/flights" className="font-medium underline underline-offset-4">
                  View my bookings
                </Link>
              </AlertDescription>
            </Alert>
          )}
          <FormAlert message={formError} />

          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="deactivate-password">Password</FieldLabel>
            <Input
              id="deactivate-password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              {...register("password")}
            />
            <FieldError errors={[errors.password]} />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Keep my account
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy && <Spinner />}
              Deactivate
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
