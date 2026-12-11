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
  // The backend saves these when a reservation is cancelled (from its source code).
  // Whether GET /hotel-bookings/{id} returns them is UNCONFIRMED.
  cancelledAt?: string;
  refundAmount?: number;
  refundPercentage?: number;
  rooms: HotelReservationRoom[];
  hotel: { id: string; name: string; city: string; country: string } | null;
  // Shape taken from Abdelrahman's types, UNCONFIRMED against a real response.
  refund?: { id: string; amount: number; currency: string; status: RefundStatus; createdAt: string } | null;
}

export interface HotelReservationsResponse {
  data: HotelReservation[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// GET /hotel-bookings/{id}/refund-preview. From the backend source, UNCONFIRMED against a live response.
export interface HotelRefundPreview {
  reservationId: string;
  reference?: string;
  totalPrice: number;
  checkIn: string;
  daysRemaining: number;
  refundPercentage: number;
  refundAmount: number;
  tiers: { daysBefore: number; refundPercentage: number }[];
}

// POST /hotel-bookings/{id}/cancel. From the backend source, UNCONFIRMED against a live response.
export interface HotelCancelResponse {
  reservationId: string;
  reference?: string;
  status: BookingStatus;
  cancelledAt: string;
  refundPercentage: number;
  refundAmount: number;
  refund: unknown; // refund record, null when nothing is refunded; its shape is unconfirmed, so it is not displayed
  refundWarning?: string; // set when the reservation was cancelled but the refund could not be issued
}