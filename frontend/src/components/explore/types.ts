import type { CityGroup } from "@/components/itineraries/types";

export interface PublicItinerarySearchItem {
  _id: string;
  title: string;
  countries: string[];
  startDate: string;
  /** Number of days (ITN-21 duration). */
  dayCount?: number;
  clonedFrom?: {
    itineraryId?: string;
    ownerId?: string;
    ownerName?: string;
    title?: string;
  } | null;
  createdAt: string;
  author: {
    _id: string;
    name: string;
  };
}

export interface PublicItinerarySearchResponse {
  data: PublicItinerarySearchItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PublicItineraryActivity {
  _id: string;
  title: string;
  description?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  images?: string[];
  /** Optional cost (ITN-10) */
  cost?: number | null;
  currency?: string | null;
}

export interface PublicItineraryDay {
  _id: string;
  city: string;
  /** "" when the day has no notes */
  notes?: string;
  dayNumber: number;
  date: string;
  activities: PublicItineraryActivity[];
}

export interface PublicItineraryDetail {
  _id: string;
  title: string;
  countries: string[];
  startDate: string;
  createdAt?: string;
  clonedFrom?: {
    itineraryId?: string;
    ownerId?: string;
    ownerName?: string;
    title?: string;
  } | null;
  author: {
    _id: string;
    name: string;
  };
  days: PublicItineraryDay[];
  cityGroups: CityGroup[];
}