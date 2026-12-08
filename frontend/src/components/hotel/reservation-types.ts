import type { BookingStatus, RefundStatus } from "@/components/payments/types";

// Shape of GET /hotel-bookings and GET /hotel-bookings/{id} (confirmed from real responses).
// "reference" and the refund object are unconfirmed for Confirmed bookings, so they are optional.
export interface HotelReservationRoom {
  roomId: string;
  name: string;
  type: string;
  maxOccupancy: number;
  pricePerNight: number;
  adults: number;
  children: number[]; // ages
}

export interface HotelReservation {
  _id: string;
  reference?: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalPrice: number;
  holdExpiresAt?: string;
  policiesAcceptedAt?: string;
  rooms: HotelReservationRoom[];
  hotel: { id: string; name: string; city: string; country: string } | null;
  // Present once a reservation was cancelled. Shape taken from Abdelrahman's types, UNCONFIRMED against a real response.
  refund?: { id: string; amount: number; currency: string; status: RefundStatus; createdAt: string } | null;
}


export interface HotelReservationsResponse {
  data: HotelReservation[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}