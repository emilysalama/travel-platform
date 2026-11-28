import type { ApiErrorBody, Query } from "./types";

// Error thrown by every API helper for a non-2xx response.
export class ApiError extends Error {
  readonly status: number;
  // field -> message, from the backend's errors[] (GEN-02 field-level messages)
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, body: Partial<ApiErrorBody> | null) {
    const raw = body?.message;
    const message = Array.isArray(raw) ? raw.join(". ") : raw || defaultMessage(status);
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = {};
    for (const e of body?.errors ?? []) {
      if (e?.field && !(e.field in this.fieldErrors)) this.fieldErrors[e.field] = e.message;
    }
  }
}

function defaultMessage(status: number): string {
  if (status === 401) return "Please log in to continue.";
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "Not found.";
  if (status === 409) return "This conflicts with existing data.";
  if (status === 429) return "Too many attempts. Please try again later.";
  if (status >= 500) return "Something went wrong on our side. Please try again.";
  return "Request failed.";
}

// "/auth/me" + { page: 2 } -> "/auth/me?page=2" (undefined/null/"" are skipped)
export function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    const values = Array.isArray(value) ? value : [value];
    for (const v of values) {
      if (v !== undefined && v !== null && v !== "") params.append(key, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${path}${path.includes("?") ? "&" : "?"}${qs}` : path;
}

// JSON body unless it is FormData (uploads) or absent
export function encodeBody(body: unknown, headers: Headers): BodyInit | undefined {
  if (body === undefined) return undefined;
  if (body instanceof FormData) return body;
  headers.set("Content-Type", "application/json");
  return JSON.stringify(body);
}

export async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, typeof data === "object" ? (data as ApiErrorBody) : null);
  }
  return data as T;
}
