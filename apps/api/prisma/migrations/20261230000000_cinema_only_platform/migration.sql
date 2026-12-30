-- Transform PULSE platform to 100% PULSE Cinema 3D (drop legacy Concert data & tables)
-- Preserves 100% of Users, Cinemas, Studios, Movies, Showtimes, CinemaPricingRules, Holidays, and Cinema Bookings/Payments/Tickets.

-- Delete legacy Concert bookings first because Booking.eventId uses ON DELETE RESTRICT (cascades to Concert BookingSeat/Ticket/Payment)
DELETE FROM "Booking"
WHERE "eventId" IN (SELECT id FROM "Event" WHERE "type" = 'CONCERT');

DELETE FROM "Event" WHERE "type" = 'CONCERT';

DROP TABLE IF EXISTS "Artist" CASCADE;
DROP TABLE IF EXISTS "ScheduleSlot" CASCADE;
DROP TABLE IF EXISTS "FaqItem" CASCADE;

DROP INDEX IF EXISTS "Event_type_published_idx";
ALTER TABLE "Event" DROP COLUMN IF EXISTS "type";
DROP TYPE IF EXISTS "EventType";
