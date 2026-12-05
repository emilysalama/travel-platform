export type NotificationType =
  | "BOOKING_CONFIRMED"
  | "BOOKING_CANCELLED"
  | "REFUND"
  | "FLIGHT_SCHEDULE_CHANGED"
  | "FLIGHT_CANCELLED"
  | "ACCOUNT_SUSPENDED"
  | "PROVIDER_DEACTIVATED"
  | string;

export interface NotificationItem {
  _id?: string;
  id?: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
  data?: Record<string, unknown>;
}

export interface NotificationsPageResponse {
  data: NotificationItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
