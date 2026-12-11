// Puts backend validation errors on the matching react-hook-form fields
// (GEN-02). Returns the message to show above the form for anything that
// is not tied to a field.
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "./shared";

export function applyApiErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
): string | null {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again.";
  const fields = Object.entries(error.fieldErrors);
  for (const [field, message] of fields) setError(field as Path<T>, { type: "server", message });
  return fields.length ? null : error.message;
}
