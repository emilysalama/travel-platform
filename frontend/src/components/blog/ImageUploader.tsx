"use client";

import type { paths } from "../../lib/api/schema";

type UploadRequest =
  paths["/api/uploads/images"]["post"]["requestBody"]["content"]["multipart/form-data"];

export interface ImageUploaderProps {
  context: UploadRequest["context"];
  /** Number of additional images the parent can still accept. */
  maxFiles: number;
  /** Receives only the newly uploaded URLs, unchanged from the API response. */
  onUploaded: (urls: string[]) => void;
}

export function ImageUploader(_props: ImageUploaderProps) {
  // Placeholder until the upload UI is implemented.
  return null;
}
