// Response of GET /hotels/search. Swagger doesn't declare it, so these are written by hand.
// TODO: check the field names against the real response.
export interface HotelSearchItem {
  id: string;
  name: string;
  city: string;
  country: string;
  starClass: number;
  photos?: string[];
  averageRating?: number | null;
  ratingCount?: number;
  pricePerNight?: number; // price of the cheapest free room
  availableRooms?: number; // price of the cheapest free room
}

export interface HotelSearchResponse {
  data: HotelSearchItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// What a result card needs to keep the search dates when it links to the hotel page
export interface StayQuery {
  checkIn: string;
  checkOut: string;
  guests: string;
  rooms: string;
}