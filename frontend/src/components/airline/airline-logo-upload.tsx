"use client";
// FLT-01 / GEN-08 airline logo upload (Member 2, Halla): PATCH /api/airlines/me/logo, multipart
// field "image". The backend keeps exactly one logo per airline, so a new upload replaces the old
// one. The JPG/PNG and 5 MB checks here only save a round trip: the backend checks the file's
// real content again, and its error message is always shown.
import { useRouter } from "next/navigation";
import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png"];

/** Same wording as the backend's upload errors. */
function checkFile(file: File): string | null {
  if (!TYPES.includes(file.type)) return "Only JPG and PNG images are accepted";
  if (file.size > MAX_BYTES) return "The image must be 5 MB or smaller";
  return null;
}

export function AirlineLogoUpload({ hasLogo }: { hasLogo: boolean }) {
  const router = useRouter();
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.currentTarget.files?.[0] ?? null;
    setFormError(null);
    setFieldError(picked ? checkFile(picked) : null);
    setFile(picked);
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget; // React clears currentTarget after an await
    if (!file || busy) return;
    const problem = checkFile(file);
    if (problem) {
      setFieldError(problem);
      return;
    }
    setBusy(true);
    setFormError(null);
    const body = new FormData();
    body.append("image", file);
    try {
      await apiFetch("/airlines/me/logo", { method: "PATCH", body });
      toast.success(hasLogo ? "Logo replaced." : "Logo uploaded.");
      setFile(null);
      form.reset();
      router.refresh();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not upload the logo. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={upload} noValidate className="space-y-4">
      <FormAlert message={formError} />
      <Field data-invalid={!!fieldError}>
        <FieldLabel htmlFor={inputId}>{hasLogo ? "Replace logo" : "Upload a logo"}</FieldLabel>
        <Input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png"
          onChange={choose}
          disabled={busy}
          aria-invalid={!!fieldError}
        />
        {fieldError ? (
          <FieldError>{fieldError}</FieldError>
        ) : (
          <FieldDescription>JPG or PNG, up to 5 MB. An airline has one logo; uploading replaces it.</FieldDescription>
        )}
      </Field>
      <Button type="submit" disabled={!file || !!fieldError || busy}>
        {busy ? "Uploading…" : hasLogo ? "Replace logo" : "Upload logo"}
      </Button>
    </form>
  );
}
