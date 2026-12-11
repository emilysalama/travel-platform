"use client";
// Forgot password (ACC-07, bonus). The backend answers the same way whether or not the
// email has an account, so the confirmation never says whether the account exists.
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheckIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/common/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch, applyApiErrors } from "@/lib/api";
import { forgotPasswordSchema, type ForgotPasswordValues } from "./schemas";

export function ForgotPasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resentAt, setResentAt] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await apiFetch<{ message: string }>("/auth/forgot-password", { method: "POST", body: values });
      setSentTo(values.email);
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  // Sends a fresh link to the same address; the backend makes the previous link stop working.
  async function resend() {
    if (!sentTo) return;
    setResending(true);
    setFormError(null);
    try {
      await apiFetch<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email: sentTo } });
      setResentAt(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "Could not send the link. Please try again.");
    } finally {
      setResending(false);
    }
  }

  if (sentTo) {
    return (
      <div className="space-y-6">
        <FormAlert message={formError} />
        <Alert>
          <MailCheckIcon />
          <AlertTitle>Check your inbox</AlertTitle>
          <AlertDescription>
            If an account exists for {sentTo}, we have sent it a link to reset your password. The link expires in 30
            minutes and works once.
          </AlertDescription>
        </Alert>
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <Button type="button" variant="outline" size="lg" className="sm:flex-1" onClick={resend} disabled={resending}>
            {resending ? "Sending…" : "Send another link"}
          </Button>
          <Button asChild size="lg" className="sm:flex-1">
            <Link href="/login">Back to log in</Link>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {resentAt
            ? `A new link was sent at ${resentAt}. Earlier links no longer work.`
            : "Requesting a new link makes the previous one stop working."}{" "}
          <button
            type="button"
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => {
              reset({ email: sentTo });
              setSentTo(null);
              setResentAt(null);
              setFormError(null);
            }}
          >
            Use a different email
          </button>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
          <FieldError errors={[errors.email]} />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Back to log in
        </Link>
      </p>
    </form>
  );
}
