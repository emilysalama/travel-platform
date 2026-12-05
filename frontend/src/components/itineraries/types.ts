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
};

/** One day of GET /api/itineraries/:id/days. The date is derived from the start date. */
export type DayView = {
  _id: string;
  city: string;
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