"use client";

import type { paths } from "@/lib/api/schema";
import { useId, useState, type ChangeEvent } from "react";
import { FormAlert } from "@/components/common/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api";

type UploadRequest =
  paths["/api/uploads/images"]["post"]["requestBody"]["content"]["multipart/form-data"];

export interface ImageUploaderProps {
  context: UploadRequest["context"];
  onUploadingChange?: (uploading: boolean) => void;
  /** Number of additional images the parent can still accept. */
  maxFiles: number;
  /** Receives only the newly uploaded URLs, unchanged from the API response. */
  onUploaded: (urls: string[]) => void | Promise<void>;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function ImageUploader({ context, maxFiles, onUploaded, onUploadingChange }: ImageUploaderProps) {
  const inputId = useId();
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const limit = Math.max(0, Math.min(Math.floor(maxFiles), context === "airline-logo" ? 1 : 5));

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (isUploading || !files.length) return;

    setError(null);
    if (files.length > limit) {
      setError(`Choose at most ${limit} additional images.`);
      return;
    }

    const invalid = files.find((file) =>
      !["image/jpeg", "image/png"].includes(file.type) || file.size > MAX_IMAGE_BYTES
    );
    if (invalid) {
      setError(`${invalid.name} must be a JPG or PNG image of 5 MB or less.`);
      return;
    }

    const body = new FormData();
    body.append("context", context);
    for (const file of files) body.append("images", file);

    setIsUploading(true);
    onUploadingChange?.(true);
    try {
      const result = await apiFetch<{ files: { url: string }[] }>("/uploads/images", {
        method: "POST",
        body,
      });
      await onUploaded(result.files.map(({ url }) => url));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The images could not be added. Try again.");
    } finally {
      setIsUploading(false);
      onUploadingChange?.(false);
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>Upload images</Label>
      <Input
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        multiple={limit > 1}
        disabled={isUploading || limit === 0}
        aria-describedby={`${inputId}-help`}
        aria-invalid={Boolean(error)}
        onChange={upload}
      />
      <p id={`${inputId}-help`} className="text-sm text-muted-foreground">
        {limit > 0 ? "JPG or PNG, up to 5 MB each." : "No image slots remaining."}
      </p>
      {isUploading && <p role="status">Adding images…</p>}
      <FormAlert message={error} />
    </div>
  );
}
