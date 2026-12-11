// Every page route of the app, registered up front so nobody else edits
// this file (M1 owns it). Owner of each page in the comment.
import type { Role } from "@/lib/api/types";

export interface NavItem {
  label: string;
  href: string;
  description?: string;
  // who sees the link; omitted = everyone (guests included)
  roles?: Role[];
}

// Header, left side (public pages)
export const MAIN_NAV: NavItem[] = [
  { label: "Flights", href: "/flights" }, // M3 Ziad
  { label: "Hotels", href: "/hotels" }, // M5 Ahmed
  { label: "Itineraries", href: "/explore/itineraries" }, // M6 Abdelrahman
  { label: "Blog", href: "/blog" }, // M8 Sara
];

// Header button that takes staff to their area
export const ROLE_AREA: Partial<Record<Role, NavItem>> = {
  admin: { label: "Admin", href: "/admin" },
  airline_moderator: { label: "Airline dashboard", href: "/dashboard/airline" },
  hotel_moderator: { label: "Hotel dashboard", href: "/dashboard/hotel" },
};

// User dropdown menu
export const USER_MENU: NavItem[] = [
  { label: "My flight bookings", href: "/bookings/flights", roles: ["user"] }, // M3
  { label: "My hotel reservations", href: "/bookings/hotels", roles: ["user"] }, // M5
  { label: "My hotel reviews", href: "/my-hotel-reviews", roles: ["user"] }, // M4 Mariam
  { label: "My itineraries", href: "/itineraries", roles: ["user"] }, // M7 Arwa
  { label: "Favourites", href: "/favourites", roles: ["user"] }, // BON-02
  { label: "My posts", href: "/blog/mine", roles: ["user"] }, // M8
  { label: "Notifications", href: "/notifications" }, // M6
  { label: "Account", href: "/account" }, // M1 Emily
  { label: "Change password", href: "/change-password" }, // M1
];

// Section navigation inside /admin (M1 owns the layout and overview)
export const ADMIN_NAV: NavItem[] = [
  { label: "Overview", href: "/admin" }, // M1
  { label: "Accounts", href: "/admin/accounts", description: "Search accounts, suspend or reactivate, reset passwords" }, // M1
  { label: "New moderator", href: "/admin/moderators/new", description: "Create an airline or hotel moderator" }, // M4 Mariam
  { label: "New airline", href: "/admin/airlines/new", description: "Create an airline profile" }, // M2 Halla
  { label: "New hotel", href: "/admin/hotels/new", description: "Create a hotel profile" }, // M4
  { label: "Providers", href: "/admin/providers", description: "Deactivate or reactivate airlines and hotels" }, // M6
  { label: "Bookings", href: "/admin/bookings", description: "All flight and hotel bookings (read-only)" }, // M6
  { label: "Reports", href: "/admin/reports", description: "Review reported content" }, // M8
  { label: "Audit log", href: "/admin/audit-log", description: "History of admin actions" }, // M6
  { label: "Analytics", href: "/admin/analytics", description: "Bookings and revenue per provider" }, // BON-01
];

// Section navigation inside /dashboard/airline (M2 Halla)
export const AIRLINE_NAV: NavItem[] = [
  { label: "Overview", href: "/dashboard/airline" },
  { label: "Airline profile", href: "/dashboard/airline/profile", description: "Name, code and logo" },
  { label: "Policies", href: "/dashboard/airline/policies", description: "Extra baggage and cancellation refunds" },
  { label: "Flights", href: "/dashboard/airline/flights", description: "Cabins, schedule, bookings, cancellation" },
  { label: "New flight", href: "/dashboard/airline/flights/new", description: "Create a flight" },
];

// Section navigation inside /dashboard/hotel (M4 Mariam)
export const HOTEL_NAV: NavItem[] = [
  { label: "Overview", href: "/dashboard/hotel" },
  { label: "Hotel profile", href: "/dashboard/hotel/profile", description: "Details, photos and amenities" },
  { label: "Rooms", href: "/dashboard/hotel/rooms", description: "Rooms, availability ranges and blocked dates" },
  { label: "Room status", href: "/dashboard/hotel/availability", description: "Available, booked or blocked per date range" },
  { label: "Policies", href: "/dashboard/hotel/policies", description: "Check-in/out times and cancellation tiers" },
  { label: "Reservations", href: "/dashboard/hotel/reservations", description: "Reservations for your hotel" },
];

// Other routes, for reference (no menu link):
// /login, /register, /change-password, /account, /forbidden ............ M1
// /flights/[id], /flights/book, /bookings/flights/[id] .................. M3
// /hotels/[id], /hotels/[id]/book, /bookings/hotels/[id] ................ M5
// /checkout/[type]/[id], /checkout/success .............................. M6
// /explore/itineraries/[id] ............................................. M6
// /itineraries/new, /itineraries/[id], /itineraries/[id]/edit ........... M7
// /blog/[id], /blog/authors/[id], /blog/new, /blog/[id]/edit ............ M8
// /dashboard/airline/flights/[id] ....................................... M2
// /my-hotel-reviews/[bookingId] ......................................... M4

export function visibleTo(items: NavItem[], role: Role | null): NavItem[] {
  return items.filter((i) => !i.roles || (role !== null && i.roles.includes(role)));
}
