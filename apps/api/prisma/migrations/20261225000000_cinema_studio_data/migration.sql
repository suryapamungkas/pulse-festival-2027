-- Additive PULSE Cinema Domain Migration (preserves all existing Concert tables & partial unique index booking_seat_one_active)

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('CONCERT', 'CINEMA');

-- CreateEnum
CREATE TYPE "City" AS ENUM ('SURABAYA', 'JAKARTA');

-- CreateEnum
CREATE TYPE "StudioType" AS ENUM ('REGULAR', 'PREMIERE');

-- CreateEnum
CREATE TYPE "CinemaSeatCategory" AS ENUM ('REGULAR', 'SWEETBOX', 'PREMIERE', 'WHEELCHAIR');

-- CreateEnum
CREATE TYPE "AgeRating" AS ENUM ('SU', 'R13', 'D17', 'D21');

-- CreateEnum
CREATE TYPE "DayType" AS ENUM ('MON_THU', 'FRI', 'WEEKEND_HOLIDAY');

-- AlterTable: Event
ALTER TABLE "Event" ADD COLUMN "type" "EventType" NOT NULL DEFAULT 'CONCERT';

-- AlterTable: EventSeat
ALTER TABLE "EventSeat"
  ADD COLUMN "category" "CinemaSeatCategory",
  ADD COLUMN "pairId" TEXT,
  ADD COLUMN "studioSeatKey" TEXT;

-- CreateTable: Cinema
CREATE TABLE "Cinema" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" "City" NOT NULL,
    "address" TEXT NOT NULL,

    CONSTRAINT "Cinema_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Studio
CREATE TABLE "Studio" (
    "id" TEXT NOT NULL,
    "cinemaId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "studioType" "StudioType" NOT NULL,
    "layoutConfig" JSONB NOT NULL,

    CONSTRAINT "Studio_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Movie
CREATE TABLE "Movie" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "synopsis" TEXT NOT NULL,
    "genre" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "ageRating" "AgeRating" NOT NULL,
    "posterUrl" TEXT NOT NULL,
    "trailerUrl" TEXT,
    "releaseYear" INTEGER NOT NULL,

    CONSTRAINT "Movie_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Showtime
CREATE TABLE "Showtime" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "dayType" "DayType" NOT NULL,
    "serviceFee" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Showtime_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CinemaPricingRule
CREATE TABLE "CinemaPricingRule" (
    "id" TEXT NOT NULL,
    "city" "City" NOT NULL,
    "category" "CinemaSeatCategory" NOT NULL,
    "dayType" "DayType" NOT NULL,
    "price" INTEGER NOT NULL,

    CONSTRAINT "CinemaPricingRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Holiday
CREATE TABLE "Holiday" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Event_type_published_idx" ON "Event"("type", "published");
CREATE INDEX "EventSeat_pairId_idx" ON "EventSeat"("pairId");
CREATE UNIQUE INDEX "Cinema_slug_key" ON "Cinema"("slug");
CREATE INDEX "Cinema_city_idx" ON "Cinema"("city");
CREATE UNIQUE INDEX "Studio_cinemaId_name_key" ON "Studio"("cinemaId", "name");
CREATE INDEX "Studio_cinemaId_idx" ON "Studio"("cinemaId");
CREATE UNIQUE INDEX "Movie_slug_key" ON "Movie"("slug");
CREATE UNIQUE INDEX "Showtime_eventId_key" ON "Showtime"("eventId");
CREATE INDEX "Showtime_studioId_startAt_idx" ON "Showtime"("studioId", "startAt");
CREATE INDEX "Showtime_movieId_startAt_idx" ON "Showtime"("movieId", "startAt");
CREATE UNIQUE INDEX "CinemaPricingRule_city_category_dayType_key" ON "CinemaPricingRule"("city", "category", "dayType");
CREATE UNIQUE INDEX "Holiday_date_key" ON "Holiday"("date");

-- AddForeignKey
ALTER TABLE "Studio" ADD CONSTRAINT "Studio_cinemaId_fkey" FOREIGN KEY ("cinemaId") REFERENCES "Cinema"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Showtime" ADD CONSTRAINT "Showtime_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Showtime" ADD CONSTRAINT "Showtime_studioId_fkey" FOREIGN KEY ("studioId") REFERENCES "Studio"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Showtime" ADD CONSTRAINT "Showtime_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;
