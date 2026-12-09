export type FavouriteItemType = "hotel" | "itinerary";

export interface FavouriteHotelItem {
  id: string;
  name: string;
  city: string;
  country: string;
  starClass?: number;
  photo?: string;
  averageRating: number | null;
  ratingCount: number;
}

export interface FavouriteItineraryItem {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
}

export interface FavouritesResponse {
  hotels: FavouriteHotelItem[];
  itineraries: FavouriteItineraryItem[];
  items: { itemType: FavouriteItemType; itemId: string }[];
}
