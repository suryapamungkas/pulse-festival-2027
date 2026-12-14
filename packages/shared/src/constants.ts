export const API_PREFIX = "/api/v1" as const;

export const MAX_SEATS_PER_BOOKING = 6 as const;
export const DEFAULT_HOLD_TTL_SECONDS = 600 as const;

export const ROLES = {
  USER: "USER",
  STAFF: "STAFF",
  ADMIN: "ADMIN",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const SEAT_STATUS = {
  AVAILABLE: "AVAILABLE",
  HELD: "HELD",
  SOLD: "SOLD",
  BLOCKED: "BLOCKED",
} as const;

export type SeatDisplayStatus = (typeof SEAT_STATUS)[keyof typeof SEAT_STATUS];
export type DbSeatStatus = "AVAILABLE" | "SOLD" | "BLOCKED";

export const BOOKING_STATUS = {
  PENDING: "PENDING",
  PAID: "PAID",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
  FAILED: "FAILED",
} as const;

export type BookingStatus = (typeof BOOKING_STATUS)[keyof typeof BOOKING_STATUS];

export const PAYMENT_STATUS = {
  PENDING: "PENDING",
  SETTLEMENT: "SETTLEMENT",
  DENIED: "DENIED",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
  REFUNDED: "REFUNDED",
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

export const ERROR_CODES = {
  VALIDATION_FAILED: "VALIDATION_FAILED",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  SEAT_UNAVAILABLE: "SEAT_UNAVAILABLE",
  BOOKING_EXPIRED: "BOOKING_EXPIRED",
  BOOKING_LIMIT_EXCEEDED: "BOOKING_LIMIT_EXCEEDED",
  INVALID_SIGNATURE: "INVALID_SIGNATURE",
  TICKET_ALREADY_USED: "TICKET_ALREADY_USED",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL: "INTERNAL",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const COMMON_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "password1",
  "password123",
  "qwerty123",
  "iloveyou",
  "admin123",
  "welcome1",
  "indonesia",
  "jakarta123",
  "abcdefgh",
  "letmein1",
  "sunshine",
  "princess",
  "football",
  "monkey123",
  "dragon12",
  "pulse2027",
]);
