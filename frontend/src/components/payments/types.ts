export type PaymentBookingType = "flight" | "hotel";

export type BookingStatus =
  | "Pending Payment"
  | "Confirmed"
  | "Completed"
  | "Cancelled"
  | "Expired";

export type RefundStatus = "Pending" | "Refunded" | "Failed";

export type RefundReason = "USER_CANCELLATION" | "PROVIDER_CANCELLATION";

export interface CancellationTier {
  daysBefore: number;
  refundPercentage: number;
}

export interface FlightBaggagePolicy {
  segment: "outbound" | "return";
  flightNumber: string | null;
  cabinClass: string;
  freeBaggageCount: number;
  baggageMaxWeightKg: number;
  extraBagPrice: number;
  maxExtraBagsPerPassenger: number;
}

export interface FlightPoliciesData {
  cancellationTiers: CancellationTier[];
  baggagePolicy: FlightBaggagePolicy | null;
  segmentBaggage: FlightBaggagePolicy[];
}

export interface HotelPoliciesData {
  cancellationTiers: CancellationTier[];
  checkInTime: string | null;
  checkOutTime: string | null;
}

export type BookingPoliciesResponse =
  | {
      bookingType: "flight";
      bookingId: string;
      accepted: boolean;
      acceptedAt: string | null;
      policies: FlightPoliciesData;
    }
  | {
      bookingType: "hotel";
      bookingId: string;
      accepted: boolean;
      acceptedAt: string | null;
      policies: HotelPoliciesData;
    };

export interface AcceptPoliciesResponse {
  bookingType: PaymentBookingType;
  bookingId: string;
  accepted: boolean;
  acceptedAt: string;
}

export interface PaymentIntentResponse {
  id: string;
  bookingType: PaymentBookingType;
  bookingId: string;
  stripePaymentIntentId: string;
  amount: number;
  currency: string;
  status: string;
  clientSecret: string | null;
}

export interface PaymentDetailsResponse {
  id: string;
  bookingType: PaymentBookingType;
  bookingId: string;
  stripePaymentIntentId: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface RefundDetailsResponse {
  id: string;
  bookingType: PaymentBookingType;
  bookingId: string;
  paymentId: string;
  stripeRefundId?: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason: RefundReason;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HotelBookingRoomSnapshot {
  roomId: string;
  name: string;
  type: string;
  maxOccupancy: number;
  pricePerNight: number;
  adults: number;
  children: number;
}

export interface HotelBookingCheckoutData {
  _id: string;
  reference?: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalPrice: number;
  holdExpiresAt?: string;
  policiesAcceptedAt?: string;
  confirmedAt?: string;
  rooms: HotelBookingRoomSnapshot[];
  hotel: {
    id: string;
    name: string;
    city: string;
    country: string;
  } | null;
  refund?: {
    id: string;
    amount: number;
    currency: string;
    status: RefundStatus;
    createdAt: string;
  } | null;
}
