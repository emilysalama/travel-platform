// Shared API types. Request/param types for every route are generated in
// schema.d.ts (npm run gen:api); response types the Swagger spec does not
// declare are written by hand in each module.

export type Role = "user" | "admin" | "airline_moderator" | "hotel_moderator";
export type ProviderType = "airline" | "hotel";

// Shape of GET /api/auth/me -> { user } (backend AuthUser, ACC-19)
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  providerType?: ProviderType;
  providerId?: string;
  mustChangePassword: boolean;
}

// Backend error shape (AllExceptionsFilter)
export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  errors?: { field: string; message: string }[];
  path?: string;
  timestamp?: string;
}

export type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue | QueryValue[]>;
