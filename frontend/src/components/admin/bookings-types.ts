export type AdminBookingType = "flight" | "hotel";

export type AdminBookingStatus =
  | "Pending Payment"
  | "Confirmed"
  | "Completed"
  | "Cancelled"
  | "Expired";

export interface AdminBookingItem {
  id: string;
  type: AdminBookingType;
  reference: string | null;
  user: {
    id: string;
    name: string | null;
    email: string | null;
  };
  provider: {
    id: string | null;
    name: string | null;
  };
  dates: {
    start: string | null;
    end: string | null;
  };
  amount: number;
  currency: string;
  status: AdminBookingStatus;
  createdAt: string;
}

export interface AdminBookingsResponse {
  data: AdminBookingItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
