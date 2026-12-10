export enum PaymentBookingType {
  FLIGHT = 'flight',
  HOTEL = 'hotel',
}

// Mirrors PAY-03 status labels (matches M3's RefundStatus enum values)
export enum RefundStatus {
  PENDING = 'Pending',
  REFUNDED = 'Refunded',
  FAILED = 'Failed',
}

export enum RefundReason {
  USER_CANCELLATION = 'user_cancellation',
  PROVIDER_CANCELLATION = 'provider_cancellation',
  FLIGHT_CHANGE = 'flight_change',
}
