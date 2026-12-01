// Response types for the itinerary endpoints (Swagger doesn't type these responses).

export type Paginated<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

/** One item of GET /api/itineraries (my itineraries). */
export type ItinerarySummary = {
  _id: string;
  title: string;
  /** Single country for now; becomes countries[] with the ITN-01 fix. */
  country: string;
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