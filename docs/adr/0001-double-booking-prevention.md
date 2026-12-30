# ADR-0001: Layered Atomic Double-Booking Prevention

## Context

PULSE CINEMA allows up to 6 seats per showtime booking across 4,360 real-time auditorium seats (4 cinemas, 8 studios, 32 showtimes) with high burst contention on premiere releases. Relying purely on client checks or non-atomic read-then-write DB queries leads to race conditions, partial holds, or double-sold seats.

## Decision

Implement a 3-layer concurrency defense:

1. **Redis Lua All-or-Nothing Lock (`HOLD_SEATS_LUA`)**: Atomically checks `EXISTS` for all requested seats before writing `SET EX` with `bookingId`. Release uses compare-and-delete (`RELEASE_SEATS_LUA`) so only lock owners can release.
2. **PostgreSQL Transaction + Partial Unique Index (`booking_seat_one_active`)**:
   `CREATE UNIQUE INDEX booking_seat_one_active ON "BookingSeat" ("eventSeatId") WHERE "isActive" = true;`
   Guarantees strict DB-level uniqueness even if Redis restarts or degrades. On Redis failure, `BookingsService` degrades to `SELECT ... FOR UPDATE SKIP LOCKED` on `EventSeat`.
3. **BullMQ Delayed Expiry + 60s Sweeper**: Expired `PENDING` bookings atomically transition via `SELECT ... FOR UPDATE`, mark `BookingSeat.isActive = false`, release Redis locks, and broadcast `seat:released`.

## Consequences

- Zero double-bookings verified under 500 parallel showtime seat hold requests (`Scenario A`), overlapping multi-seat requests (`Scenario B`), duplicate Midtrans webhooks (`Scenario C`), parallel studio QR check-ins (`Scenario D`), and Redis outage (`Scenario E`).
- Any DB write failure after Redis hold runs guaranteed `try/finally` Lua compensation so no orphaned locks persist.
