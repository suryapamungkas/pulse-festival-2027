import { BOOKING_STATUS, type BookingStatus } from "./constants";

const rupFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  return rupFormatter.format(amount);
}

const wibDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const wibTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const wibDateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatWibDate(isoDate: string | Date): string {
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  return wibDateFormatter.format(date);
}

export function formatWibTime(isoDate: string | Date): string {
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  return `${wibTimeFormatter.format(date)} WIB`;
}

export function formatWibDateTime(isoDate: string | Date): string {
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  return `${wibDateTimeFormatter.format(date)} WIB`;
}

const TERMINAL_BOOKING_STATUSES = new Set<BookingStatus>([
  BOOKING_STATUS.PAID,
  BOOKING_STATUS.EXPIRED,
  BOOKING_STATUS.CANCELLED,
  BOOKING_STATUS.FAILED,
]);

export function isTerminalBookingStatus(status: BookingStatus): boolean {
  return TERMINAL_BOOKING_STATUSES.has(status);
}

export function canTransitionBooking(from: BookingStatus, to: BookingStatus): boolean {
  if (isTerminalBookingStatus(from)) {
    return false;
  }
  return (
    from === BOOKING_STATUS.PENDING &&
    (to === BOOKING_STATUS.PAID ||
      to === BOOKING_STATUS.EXPIRED ||
      to === BOOKING_STATUS.CANCELLED ||
      to === BOOKING_STATUS.FAILED)
  );
}

export function calculateSeatsTotal(prices: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < prices.length; i++) {
    sum += prices[i] ?? 0;
  }
  return sum;
}
