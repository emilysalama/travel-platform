// Response types for the itinerary endpoints (Swagger doesn't type these responses).

export type Paginated<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

/** One item of GET /api/itineraries (my itineraries). */
export type ItinerarySummary = {
  _id: string;
  title: string;
  /** One or more countries (ITN-01). */
  countries: string[];
  startDate: string;
  isPublic: boolean;
  /** Number of days (ITN-03). */
  dayCount?: number;
  clonedFrom: {
    itineraryId: string;
    ownerId: string;
    ownerName: string;
    title: string;
  } | null;
  createdAt: string;
};

/** GET /api/itineraries/:id */
export type ItineraryDetail = ItinerarySummary;

/** One activity inside a day. */
export type Activity = {
  _id: string;
  day: string;
  title: string;
  /** null once cleared in the editor */
  description?: string | null;
  /** "HH:mm"; null once cleared */
  startTime?: string | null;
  endTime?: string | null;
  order: number;
  /** Image URLs, e.g. "/api/uploads/images/<file>.png" */
  images: string[];
  /** Optional cost (ITN-10), counted under Activities in the budget */
  cost?: number | null;
  currency?: string | null;
};

/** One day of GET /api/itineraries/:id/days. The date is derived from the start date. */
export type DayView = {
  _id: string;
  city: string;
  /** Free-text notes for the day (ITN-05); "" when none */
  notes?: string;
  dayNumber: number;
  date: string;
  activities: Activity[];
};

/** Consecutive days in the same city. */
export type CityGroup = {
  city: string;
  fromDay: number;
  toDay: number;
  dayCount: number;
};

/** GET /api/itineraries/:id/days */
export type DaysResponse = {
  itineraryId: string;
  startDate: string;
  days: DayView[];
  cityGroups: CityGroup[];
};

/** One budget entry of a day (ITN-14). */
export type BudgetEntry = {
  _id: string;
  day: string;
  category: "food" | "accommodation" | "local_transport" | "activities";
  description?: string | null;
  amount: number;
  currency: string;
};

/** One transport cost between two cities (ITN-16). */
export type TransportCost = {
  _id: string;
  /** Day of the trip (ITN-16); missing on costs added before days were required */
  day?: string | null;
  fromCity: string;
  toCity: string;
  mode?: string | null;
  amount: number;
  currency: string;
};

/** GET /api/itineraries/:id/budgets: everything in its original currency. */
export type BudgetsResponse = {
  budgetEntries: BudgetEntry[];
  transportCosts: TransportCost[];
};

/** Budget categories of the summary (ITN-14). */
export type SummaryCategory =
  | "food"
  | "accommodation"
  | "local_transport"
  | "activities"
  | "intercity_transport"
  | "linked_bookings";

/** GET /api/itineraries/:id/budgets/summary[?currency=XXX] (ITN-14, ITN-09, ITN-18).
 * Also GET /api/itineraries/public/:id/budget-summary (no linked bookings). */
export type BudgetSummary = {
  itineraryId: string;
  currency: string;
  total: number;
  byCategory: Record<SummaryCategory, number>;
  byDay: {
    dayId: string;
    dayNumber: number;
    date: string;
    city: string;
    total: number;
    byCategory: Record<SummaryCategory, number>;
  }[];
  cityGroups: (CityGroup & { subtotal: number })[];
  /** Costs not attached to a day */
  unassignedTotal: number;
  budgetEntriesTotal: number;
  activityCostsTotal?: number;
  transportCostsTotal: number;
  linkedBookingsTotal?: number;
  breakdown: {
    originalCurrency: string;
    originalTotal: number;
    exchangeRate: number;
    convertedTotal: number;
  }[];
  /** null when nothing needed converting */
  exchangeRateDate: string | null;
  /** true when the provider was down and stored rates were used */
  exchangeRatesFromCache?: boolean;
};

/** One confirmed flight or hotel booking linked to an itinerary day (ITN-27). */
export type LinkedBooking = {
  _id: string;
  itinerary: string;
  day: string;
  bookingType: "flight" | "hotel";
  bookingId: string;
  reference: string;
  title: string;
  amount: number;
  currency: string;
};

export type LinkedBookingsResponse = {
  bookings: LinkedBooking[];
};