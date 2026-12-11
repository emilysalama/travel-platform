
"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";

import { apiFetch, applyApiErrors } from "@/lib/api";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ProviderType = "hotel" | "airline";

interface ModeratorFormValues {
  name: string;
  email: string;
  providerType: ProviderType;
  providerId: string;
}

interface CreatedModeratorResponse {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  providerType: ProviderType;
  providerId: string;
  mustChangePassword: boolean;
  temporaryPassword: string;
}

const initialValues: ModeratorFormValues = {
  name: "",
  email: "",
  providerType: "hotel",
  providerId: "",
};

export function CreateModeratorForm() {
  const [formError, setFormError] = useState("");
  const [created, setCreated] =
    useState<CreatedModeratorResponse | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ModeratorFormValues>({
    defaultValues: initialValues,
  });

  // useWatch is compatible with the React Compiler.
  const providerType = useWatch({
    control,
    name: "providerType",
  });

  // Create a hotel or airline moderator.
  async function onSubmit(values: ModeratorFormValues) {
    setFormError("");

    try {
      const result = await apiFetch<CreatedModeratorResponse>(
        "/admin/moderators",
        {
          method: "POST",
          body: {
            name: values.name.trim(),
            email: values.email.trim().toLowerCase(),
            providerType: values.providerType,
            providerId: values.providerId.trim(),
          },
        },
      );

      setCreated(result);
    } catch (error) {
      const message = applyApiErrors(error, setError);

      if (message) {
        setFormError(message);
      }
    }
  }

  // Clear the form before creating another moderator.
  function handleCreateAnother() {
    reset(initialValues);
    setFormError("");
    setCreated(null);
  }

  // Success screen.
  if (created) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            Moderator created successfully
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-5">
          <p role="status" className="text-sm">
            The moderator account has been created.
          </p>

          <div className="space-y-2">
            <p>
              <strong>Name:</strong> {created.name}
            </p>

            <p>
              <strong>Email:</strong> {created.email}
            </p>

            <p>
              <strong>Role:</strong> {created.role}
            </p>

            <p>
              <strong>Provider type:</strong>{" "}
              {created.providerType}
            </p>

            <p className="break-all">
              <strong>Provider ID:</strong>{" "}
              <span className="font-mono">
                {created.providerId}
              </span>
            </p>

            <p className="break-all">
              <strong>Moderator ID:</strong>{" "}
              <span className="font-mono">
                {created.id}
              </span>
            </p>
          </div>

          {/* Temporary password is returned only once */}
          <div className="space-y-3 rounded-lg border border-border p-4">
            <p className="font-medium">
              Temporary password
            </p>

            <p className="text-sm text-muted-foreground">
              This password is shown only once.
              Copy it now and share it securely
              with the assigned moderator.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <code className="break-all rounded-md bg-muted p-3 text-sm">
                {created.temporaryPassword}
              </code>

              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  navigator.clipboard.writeText(
                    created.temporaryPassword,
                  )
                }
              >
                Copy password
              </Button>
            </div>

            <p className="text-sm text-muted-foreground">
              Do not include this password in Git,
              screenshots, or documentation.
            </p>
          </div>

          {/* First-login password change */}
          {created.mustChangePassword && (
            <div className="rounded-md border border-border bg-muted p-4">
              <p className="font-medium">
                Password change required
              </p>

              <p className="mt-1 text-sm text-muted-foreground">
                The moderator must change their temporary
                password when they first log in.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={handleCreateAnother}
            >
              Create another moderator
            </Button>

            <Button
              type="button"
              variant="outline"
              asChild
            >
              <Link href="/admin">
                Back to Admin Dashboard
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Moderator creation form.
  return (
    <Card>
      <CardHeader>
        <CardTitle>Moderator information</CardTitle>
      </CardHeader>

      <CardContent>
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-6"
        >
          {/* General backend error */}
          {formError && (
            <div
              role="alert"
              className="rounded-md border border-destructive p-3 text-sm text-destructive"
            >
              {formError}
            </div>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            {/* Moderator name */}
            <div className="space-y-2">
              <Label htmlFor="moderator-name">
                Moderator name
              </Label>

              <Input
                id="moderator-name"
                placeholder="Hotel Manager"
                autoComplete="off"
                aria-invalid={!!errors.name}
                {...register("name", {
                  required: "Moderator name is required.",
                  validate: (value) =>
                    value.trim().length > 0 ||
                    "Moderator name cannot be empty.",
                  maxLength: {
                    value: 100,
                    message:
                      "Name cannot exceed 100 characters.",
                  },
                })}
              />

              {errors.name && (
                <p className="text-sm text-destructive">
                  {errors.name.message}
                </p>
              )}
            </div>

            {/* Moderator email */}
            <div className="space-y-2">
              <Label htmlFor="moderator-email">
                Moderator email
              </Label>

              <Input
                id="moderator-email"
                type="email"
                placeholder="manager@example.com"
                autoComplete="off"
                aria-invalid={!!errors.email}
                {...register("email", {
                  required: "Email is required.",
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: "Enter a valid email address.",
                  },
                  maxLength: {
                    value: 254,
                    message:
                      "Email cannot exceed 254 characters.",
                  },
                })}
              />

              {errors.email && (
                <p className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            {/* Provider type */}
            <div className="space-y-2">
              <Label htmlFor="provider-type">
                Moderator type
              </Label>

              <select
                id="provider-type"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                aria-invalid={!!errors.providerType}
                {...register("providerType", {
                  required: "Select a moderator type.",
                })}
              >
                <option value="hotel">
                  Hotel moderator
                </option>

                <option value="airline">
                  Airline moderator
                </option>
              </select>

              {errors.providerType && (
                <p className="text-sm text-destructive">
                  {errors.providerType.message}
                </p>
              )}
            </div>

            {/* Provider ID */}
            <div className="space-y-2">
              <Label htmlFor="provider-id">
                {providerType === "hotel"
                  ? "Hotel ID"
                  : "Airline ID"}
              </Label>

              <Input
                id="provider-id"
                placeholder="Enter the provider MongoDB ID"
                autoComplete="off"
                aria-invalid={!!errors.providerId}
                {...register("providerId", {
                  required: "Provider ID is required.",
                  validate: (value) =>
                    /^[a-fA-F0-9]{24}$/.test(value.trim()) ||
                    "Enter a valid 24-character MongoDB ID.",
                })}
              />

              {errors.providerId && (
                <p className="text-sm text-destructive">
                  {errors.providerId.message}
                </p>
              )}

              <p className="text-sm text-muted-foreground">
                Enter the ID of an existing active{" "}
                {providerType === "hotel"
                  ? "hotel"
                  : "airline"}
                .
              </p>
            </div>
          </div>

          {/* Provider assignment explanation */}
          <div className="rounded-md border border-border p-4">
            <p className="font-medium">
              Provider assignment
            </p>

            <p className="mt-2 text-sm text-muted-foreground">
              The moderator will be assigned to
              the selected hotel or airline.
              The backend verifies that the provider
              exists and is active.
            </p>

            <p className="mt-2 text-sm text-muted-foreground">
              A temporary password is generated by
              the backend after successful creation.
            </p>
          </div>

          {/* Form actions */}
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Creating moderator..."
                : "Create moderator"}
            </Button>

            <Button
              type="button"
              variant="outline"
              asChild
            >
              <Link href="/admin">
                Cancel
              </Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
