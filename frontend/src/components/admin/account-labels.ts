// Labels for account roles and statuses (admin accounts page, ACC-14). Plain module so
// both server and client components can import it.
export const ROLE_OPTIONS = [
  { value: "user", label: "Registered user" },
  { value: "airline_moderator", label: "Airline moderator" },
  { value: "hotel_moderator", label: "Hotel moderator" },
  { value: "admin", label: "Administrator" },
] as const;

export const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "deactivated", label: "Deactivated" },
] as const;
