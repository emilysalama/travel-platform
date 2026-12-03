// Hand-written response types for Flights and Flight Bookings modules.
// Mirrors backend DTOs in backend/src/flights/dto and backend/src/flight-bookings/dto.

export type CabinClass = "Economy" | "Premium Economy" | "Business" | "First";

export type FlightStatus = "Scheduled" | "Cancelled" | "Departed";

export type BookingStatus =
  | "Pending Payment"
  | "Confirmed"
  | "Completed"
  | "Cancelled"
  | "Expired";

export type PassengerType = "adult" | "child" | "infant";

export type RefundStatus = "Pending" | "Refunded" | "Failed";

export interface AirportOption {
  iataCode: string;
  name: string;
  city: string;
  country: string;
  timeZone: string;
}

export interface FlightCabinOption {
  cabinClass: CabinClass;
  price: number;
  totalSeats: number;
  availableSeats: number;
  freeBaggageCount: number;
  baggageMaxWeightKg: number;
}

export interface CancellationTier {
  daysBeforeDeparture: number;
  refundPercentage: number;
}

export interface FlightResultItem {
  id: string;
  flightNumber: string;
  airlineName: string;
  airlineLogo?: string;
  departureAirport: string;
  departureAirportName?: string;
  arrivalAirport: string;
  arrivalAirportName?: string;
  departureTimeUtc: string;
  departureTimeLocal: string;
  arrivalTimeUtc: string;
  arrivalTimeLocal: string;
  duration: string;
  status: FlightStatus;
  cabins: FlightCabinOption[];
  extraBagPrice: number;
  maxExtraBagsPerPassenger: number;
  cancellationPolicy: CancellationTier[];
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface RoundTripSearchResponse {
  outbound: PaginatedResponse<FlightResultItem>;
  returnFlights: PaginatedResponse<FlightResultItem>;
}

export interface PassengerSummary {
  fullName: string;
  type: PassengerType;
  passportNumber: string;
  extraBags: number;
  extraBaggageWeightsKg?: number[];
  extraBaggageFee: number;
  seatNumber?: string;
}

export interface FlightSegmentSummary {
  flightId: string;
  flightNumber: string;
  airlineName: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: string;
  arrivalTime: string;
  cabinClass: CabinClass;
  seatPrice: number;
}

export interface BookingSummaryResponse {
  segments: FlightSegmentSummary[];
  passengers: PassengerSummary[];
  totalSeats: number;
  fareTotal: number;
  baggageTotal: number;
  totalAmount: number;
  currency: string;
}

export interface FlightBookingResponse {
  id: string;
  bookingReference: string;
  status: BookingStatus;
  isRoundTrip: boolean;
  segments: FlightSegmentSummary[];
  passengers: PassengerSummary[];
  totalSeats: number;
  fareTotal: number;
  baggageTotal: number;
  totalAmount: number;
  currency: string;
  expiresAt: string;
  policyAcceptedAt?: string;
  paidAt?: string;
  paymentId?: string;
  eTicketUrl?: string;
  cancellation?: {
    cancelledAt: string;
    refundAmount: number;
    refundPercentage: number;
    refundStatus: RefundStatus;
    reason?: string;
  };
}

export interface FlightETicketResponse {
  ticketNumber: string;
  bookingReference: string;
  issuedTo: string[];
  flights: FlightSegmentSummary[];
  issueDate: string;
  status: BookingStatus;
}
