"use client";
// Login form (ACC-04, ACC-05). The backend sets the httpOnly cookies (ACC-19);
// this only stores the returned user in the ["auth","me"] cache and redirects.
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleCheckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm, type UseFormSetError } from "react-hook-form";
import { FormAlert } from "@/components/common/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch, applyApiErrors, type CurrentUser } from "@/lib/api";
import { ROLE_HOME, safeNext } from "@/lib/auth/routes";
import { CURRENT_USER_KEY, useCurrentUser } from "@/lib/auth/use-current-user";
import { loginSchema, type LoginValues } from "./schemas";

// Areas that only one role can open (the guard layouts send everyone else to /forbidden).
const ROLE_ONLY_AREAS: { pattern: RegExp; role: CurrentUser["role"] }[] = [
  { pattern: /^\/admin(\/|\?|$)/, role: "admin" },
  { pattern: /^\/dashboard\/airline(\/|\?|$)/, role: "airline_moderator" },
  { pattern: /^\/dashboard\/hotel(\/|\?|$)/, role: "hotel_moderator" },
  { pattern: /^\/(bookings|checkout|itineraries|favourites|my-hotel-reviews)(\/|\?|$)/, role: "user" },
];

// Where to go after logging in: forced password change first, then ?next= (never back
// to the auth pages, never to an area this role cannot open), then the role's home page.
function destination(user: CurrentUser, next: string | null): string {
  if (user.mustChangePassword) return "/change-password";
  const home = ROLE_HOME[user.role];
  const target = safeNext(next, home);
  if (/^\/(login|register)(\/|\?|$)/.test(target)) return home;
  const area = ROLE_ONLY_AREAS.find((a) => a.pattern.test(target));
  return area && area.role !== user.role ? home : target;
}

function loginErrorMessage(error: unknown, setError: UseFormSetError<LoginValues>) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Invalid email or password.";
    if (error.status === 403) return "This account is suspended. Contact the platform admin if you think this is a mistake.";
    if (error.status === 429) return error.message; // lockout message with the minutes left (ACC-05)
  }
  return applyApiErrors(error, setError);
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const justRegistered = params.get("registered") === "1";
  const justReset = params.get("reset") === "1"; // ACC-07: back from /reset-password
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  // Already logged in (e.g. back button): skip the form.
  useEffect(() => {
    if (currentUser && !done) router.replace(destination(currentUser, next));
  }, [currentUser, done, next, router]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const { user } = await apiFetch<{ user: CurrentUser }>("/auth/login", { method: "POST", body: values });
      setDone(true);
      queryClient.setQueryData(CURRENT_USER_KEY, user);
      // Full page load: the server components and the header re-render with the
      // new cookies. router.replace + router.refresh could leave the page stuck on
      // "Logging in..." when the destination was still compiling.
      window.location.replace(destination(user, next));
    } catch (error) {
      setFormError(loginErrorMessage(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {justRegistered && !formError && (
        <Alert>
          <CircleCheckIcon />
          <AlertDescription>Your account was created. Log in to continue.</AlertDescription>
        </Alert>
      )}
      {justReset && !formError && (
        <Alert>
          <CircleCheckIcon />
          <AlertDescription>Your password was reset. Log in with your new password.</AlertDescription>
        </Alert>
      )}
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
          <FieldError errors={[errors.email]} />
        </Field>
        <Field data-invalid={!!errors.password}>
          <div className="flex items-center justify-between gap-3">
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Link href="/forgot-password" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Forgot password?
            </Link>
          </div>
          <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...register("password")} />
          <FieldError errors={[errors.password]} />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || done}>
        {isSubmitting || done ? "Logging in…" : "Log in"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
