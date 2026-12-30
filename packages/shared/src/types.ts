import type { BookingStatus, ErrorCode, PaymentStatus, Role } from "./constants";

export interface ApiSuccessResponse<T, M = Record<string, unknown>> {
  data: T;
  meta?: M;
}

export interface ApiErrorPayload {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  requestId: string;
}

export interface ApiErrorResponse {
  error: ApiErrorPayload;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  user: UserProfile;
}

export interface BookingSeatDetail {
  id: string;
  eventSeatId: string;
  sectionName: string;
  sectionColor: string;
  row: string;
  number: number;
  priceAtBook: number;
}

export interface BookingDetail {
  id: string;
  userId: string;
  eventId: string;
  showtimeId?: string | null;
  eventSlug: string;
  eventTitle: string;
  eventVenue: string;
  eventStartAt: string;
  status: BookingStatus;
  total: number;
  expiresAt: string;
  serverTime: string;
  remainingSeconds: number;
  createdAt: string;
  seats: BookingSeatDetail[];
  payment: {
    id: string;
    midtransOrderId: string;
    status: PaymentStatus;
    grossAmount: number;
    paidAt: string | null;
  } | null;
}

export interface PayBookingResponse {
  snapToken: string;
  redirectUrl: string | null;
  orderId: string;
  grossAmount: number;
  sandboxSimulated: boolean;
}

export interface TicketItem {
  id: string;
  eventId: string;
  eventSlug: string;
  eventTitle: string;
  eventVenue: string;
  eventStartAt: string;
  eventEndAt: string;
  sectionName: string;
  sectionColor: string;
  row: string;
  number: number;
  priceAtBook: number;
  holderName: string;
  checkedInAt: string | null;
  checkedInBy: string | null;
  bookingId: string;
}

export interface TicketQrResponse {
  ticketId: string;
  token: string;
  checkedInAt: string | null;
}

export interface CheckInResult {
  status: "VALID" | "ALREADY_USED" | "INVALID";
  message: string;
  ticketId?: string;
  holderName?: string;
  sectionName?: string;
  seatLabel?: string;
  checkedInAt?: string;
}

export interface SalesAggregate {
  eventId: string;
  eventTitle: string;
  totalRevenue: number;
  totalPaidBookings: number;
  totalTicketsSold: number;
  totalCheckedIn: number;
  totalSeats: number;
  redisDegraded: boolean;
  sections: Array<{
    sectionId: string;
    name: string;
    color: string;
    price: number;
    totalSeats: number;
    soldSeats: number;
    heldSeats: number;
    revenue: number;
  }>;
  hourlyRevenue: Array<{
    label: string;
    revenue: number;
    tickets: number;
  }>;
}

export interface AdminOrderRow {
  id: string;
  status: BookingStatus;
  total: number;
  createdAt: string;
  expiresAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
  event: {
    id: string;
    title: string;
    slug: string;
  };
  seatCount: number;
  paymentStatus: PaymentStatus | null;
  midtransOrderId: string | null;
}
