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

// Response of GET /hotels/{id}. TODO: check the field names against the real response.
export interface HotelDetails {
  id: string;
  name: string;
  address: string;
  city: string;
  country: string;
  description?: string;
  photos?: string[];
  starClass: number;
  amenities?: string[];
  averageRating?: number | null;
  ratingCount?: number;
}

// GET /hotels/{id}/policies (HTL-09, HTL-10). The tier field name is unconfirmed:
// the Swagger schema says daysBeforeDeparture but its example says daysBefore.
export interface HotelPolicies {
  checkInTime?: string;
  checkOutTime?: string;
  cancellationTiers?: { daysBefore?: number; daysBeforeDeparture?: number; refundPercentage: number }[];
}

// Real response of GET /hotels/{id} (confirmed). rooms and policies are embedded.
export interface HotelDetailsResponse {
  hotel: HotelDetails;
  rooms: unknown[];
  policies: HotelPolicies | null; // shape unconfirmed: it was null in the test hotel
}

// One row of GET /hotels/{id}/rooms/available (HTL-15). TODO: check the field names.
export interface AvailableRoom {
  id: string;
  name: string;
  type: string;
  numberOfBeds: number;
  maxOccupancy: number;
  pricePerNight: number;
  totalPrice?: number; // total for the whole stay, if the backend sends it
}

// Response of GET /itineraries/{id}/hotels (ITN-25), confirmed from a real response.
// Each stay is one city group of the itinerary; its hotels have the same shape as search results.
export interface ItineraryStay {
  city: string;
  fromDay: number;
  toDay: number;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  nights: number;
  hotels: HotelSearchItem[];
  note?: string; // set by the backend when a stay has no hotels with free rooms
}

export interface ItineraryHotelsResponse {
  itineraryId: string;
  startDate: string;
  stays: ItineraryStay[];
}