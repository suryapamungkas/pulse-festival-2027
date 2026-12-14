export const REALTIME_NAMESPACE = "/realtime" as const;

export const SOCKET_EVENTS = {
  // Server -> Client
  SEAT_HELD: "seat:held",
  SEAT_RELEASED: "seat:released",
  SEAT_SOLD: "seat:sold",
  QUOTA_UPDATED: "quota:updated",
  SEATS_SNAPSHOT: "seats:snapshot",

  // Client -> Server
  ROOM_JOIN: "room:join",
  ROOM_LEAVE: "room:leave",
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export function getEventRoom(eventId: string): string {
  return `event:${eventId}`;
}

export interface SeatHeldPayload {
  eventId: string;
  seatIds: string[];
  expiresAt: string;
  bookingId?: string;
}

export interface SeatReleasedPayload {
  eventId: string;
  seatIds: string[];
}

export interface SeatSoldPayload {
  eventId: string;
  seatIds: string[];
}

export interface QuotaUpdatedPayload {
  eventId: string;
  sectionId: string;
  remaining: number;
}

export interface SeatsSnapshotPayload {
  eventId: string;
  held: string[];
  sold: string[];
}

export interface RoomJoinPayload {
  eventId: string;
}

export interface RoomLeavePayload {
  eventId: string;
}
