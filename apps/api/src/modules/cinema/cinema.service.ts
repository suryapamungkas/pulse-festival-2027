import { HttpStatus, Injectable } from "@nestjs/common";
import { BookingStatus, SeatStatus } from "@prisma/client";
import {
  buildCategoryPriceMap,
  CITIES,
  ERROR_CODES,
  formatWibTime,
  resolveCinemaCategoryPrice,
  resolveCinemaSeatUnitPrice,
  resolveDayType,
  toWibDateKey,
  type Category,
  type CinemaCatalogResponse,
  type CinemaPricingRuleDto,
  type CinemaShowtimeSeatDto,
  type CinemaShowtimeSeatsSnapshot,
  type City,
  type StudioLayout,
} from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { getEnv } from "@/infra/env";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";
import {
  mapCinemaSeatDisplayStatus,
  mapCityToPrisma,
  mapPrismaAgeRating,
  mapPrismaCategory,
  mapPrismaCity,
  mapPrismaPricingRules,
  mapPrismaStudioType,
} from "./cinema-mappers";

@Injectable()
export class CinemaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private async getHeldSeatIds(eventId: string): Promise<Set<string>> {
    const [redisHeld, dbPending] = await Promise.all([
      this.redis.getHeldSeatIdsForEvent(eventId),
      this.prisma.bookingSeat.findMany({
        where: {
          isActive: true,
          booking: {
            eventId,
            status: BookingStatus.PENDING,
            expiresAt: { gt: new Date() },
          },
        },
        select: { eventSeatId: true },
      }),
    ]);

    const held = new Set<string>(redisHeld);
    for (const row of dbPending) {
      held.add(row.eventSeatId);
    }
    return held;
  }

  private async loadPricingAndHolidays(city?: City): Promise<{
    rules: CinemaPricingRuleDto[];
    holidays: Array<{ date: string; name: string }>;
    holidaySet: Set<string>;
  }> {
    const [ruleRows, holidayRows] = await Promise.all([
      this.prisma.cinemaPricingRule.findMany({
        where: city ? { city: mapCityToPrisma(city) } : undefined,
      }),
      this.prisma.holiday.findMany({ orderBy: { date: "asc" } }),
    ]);

    const rules = mapPrismaPricingRules(ruleRows);

    const holidays = holidayRows.map((h) => ({ date: h.date, name: h.name }));
    const holidaySet = new Set(holidays.map((h) => h.date));
    return { rules, holidays, holidaySet };
  }

  async getCatalog(query: { city?: City; date?: string }): Promise<CinemaCatalogResponse> {
    const prismaCity = query.city ? mapCityToPrisma(query.city) : undefined;

    const [cinemas, movies, showtimes, { rules, holidays, holidaySet }] = await Promise.all([
      this.prisma.cinema.findMany({
        where: prismaCity ? { city: prismaCity } : undefined,
        include: { studios: { orderBy: { name: "asc" } } },
        orderBy: [{ city: "asc" }, { name: "asc" }],
      }),
      this.prisma.movie.findMany({ orderBy: { title: "asc" } }),
      this.prisma.showtime.findMany({
        where: prismaCity ? { studio: { cinema: { city: prismaCity } } } : undefined,
        include: {
          movie: true,
          studio: { include: { cinema: true } },
        },
        orderBy: { startAt: "asc" },
      }),
      this.loadPricingAndHolidays(query.city),
    ]);

    const filteredShowtimes = query.date
      ? showtimes.filter((st) => toWibDateKey(st.startAt) === query.date)
      : showtimes;

    const eventIds = filteredShowtimes.map((st) => st.eventId);
    // Aggregate seat counts in SQL via groupBy instead of fetching all 4,360 seat rows into Node RAM
    const [sectionsRaw, groupedSeats, pendingRaw] =
      eventIds.length > 0
        ? await Promise.all([
            this.prisma.section.findMany({
              where: { eventId: { in: eventIds } },
              select: { id: true, eventId: true },
            }),
            this.prisma.eventSeat.groupBy({
              by: ["sectionId", "status"],
              where: { section: { eventId: { in: eventIds } } },
              _count: { _all: true },
            }),
            this.prisma.bookingSeat.findMany({
              where: {
                isActive: true,
                booking: {
                  eventId: { in: eventIds },
                  status: BookingStatus.PENDING,
                  expiresAt: { gt: new Date() },
                },
              },
              select: { booking: { select: { eventId: true } } },
            }),
          ])
        : [[], [], []];

    const sectionToEvent = new Map(sectionsRaw.map((sec) => [sec.id, sec.eventId]));
    const pendingByEvent = new Map<string, number>();
    for (const row of pendingRaw) {
      const evId = row.booking.eventId;
      pendingByEvent.set(evId, (pendingByEvent.get(evId) ?? 0) + 1);
    }

    const countsByEvent = new Map<string, { total: number; available: number }>();
    for (const group of groupedSeats) {
      const eventId = sectionToEvent.get(group.sectionId);
      if (!eventId) continue;
      const bucket = countsByEvent.get(eventId) ?? { total: 0, available: 0 };
      const count = group._count._all;
      bucket.total += count;
      if (group.status === SeatStatus.AVAILABLE) {
        bucket.available += count;
      }
      countsByEvent.set(eventId, bucket);
    }
    for (const [eventId, pendingCount] of pendingByEvent) {
      const bucket = countsByEvent.get(eventId);
      if (bucket) {
        bucket.available = Math.max(0, bucket.available - pendingCount);
      }
    }

    return {
      cities: CITIES,
      selectedCity: query.city ?? null,
      cinemas: cinemas.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        city: mapPrismaCity(c.city),
        address: c.address,
        studios: c.studios.map((studio) => {
          const layout = studio.layoutConfig as unknown as StudioLayout;
          const totalSeats = Array.isArray(layout?.rows)
            ? layout.rows.reduce((sum, row) => sum + row.seats.length, 0)
            : 0;
          return {
            id: studio.id,
            cinemaId: studio.cinemaId,
            name: studio.name,
            studioType: mapPrismaStudioType(studio.studioType),
            totalSeats,
          };
        }),
      })),
      movies: movies.map((m) => ({
        id: m.id,
        slug: m.slug,
        title: m.title,
        synopsis: m.synopsis,
        genre: m.genre,
        durationMinutes: m.durationMinutes,
        ageRating: mapPrismaAgeRating(m.ageRating),
        posterUrl: m.posterUrl,
        trailerUrl: m.trailerUrl,
        releaseYear: m.releaseYear,
      })),
      showtimes: filteredShowtimes.map((st) => {
        const city = mapPrismaCity(st.studio.cinema.city);
        const studioType = mapPrismaStudioType(st.studio.studioType);
        const dayType = resolveDayType(st.startAt, holidaySet);
        const baseCat: Category = studioType === "premiere" ? "premiere" : "regular";
        const minPrice = resolveCinemaCategoryPrice(city, baseCat, dayType, rules);
        const counts = countsByEvent.get(st.eventId) ?? { total: 0, available: 0 };

        return {
          id: st.id,
          eventId: st.eventId,
          cinemaId: st.studio.cinemaId,
          cinemaName: st.studio.cinema.name,
          city,
          studioId: st.studioId,
          studioName: st.studio.name,
          studioType,
          movieId: st.movieId,
          movieSlug: st.movie.slug,
          movieTitle: st.movie.title,
          ageRating: mapPrismaAgeRating(st.movie.ageRating),
          startAt: st.startAt.toISOString(),
          endAt: st.endAt.toISOString(),
          dateWib: toWibDateKey(st.startAt),
          timeWib: formatWibTime(st.startAt),
          dayType,
          serviceFee: st.serviceFee,
          minPrice,
          totalSeats: counts.total,
          availableSeats: counts.available,
        };
      }),
      pricingRules: rules,
      holidays,
      serverTime: new Date().toISOString(),
    };
  }

  async getShowtimeSeats(showtimeId: string): Promise<CinemaShowtimeSeatsSnapshot> {
    const showtime = await this.prisma.showtime.findUnique({
      where: { id: showtimeId },
      include: {
        movie: true,
        studio: { include: { cinema: true } },
      },
    });

    if (!showtime) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Jadwal tayang tidak ditemukan.",
      );
    }

    const city = mapPrismaCity(showtime.studio.cinema.city);
    const layout = showtime.studio.layoutConfig as unknown as StudioLayout;

    const [rawSeats, heldSet, { rules, holidaySet }] = await Promise.all([
      this.prisma.eventSeat.findMany({
        where: { section: { eventId: showtime.eventId } },
        orderBy: [{ y: "asc" }, { number: "asc" }],
      }),
      this.getHeldSeatIds(showtime.eventId),
      this.loadPricingAndHolidays(city),
    ]);

    const dayType = resolveDayType(showtime.startAt, holidaySet);
    const categoryPrices = buildCategoryPriceMap(city, dayType, rules);
    const rowStepFreeMap = new Map<string, boolean>();
    for (const row of layout.rows) {
      rowStepFreeMap.set(row.label, Boolean(row.isStepFree));
    }

    const seats: CinemaShowtimeSeatDto[] = rawSeats.map((seat) => {
      const category = mapPrismaCategory(seat.category);
      const unitPrice = resolveCinemaSeatUnitPrice(city, category, dayType, rules);
      const displayPrice = resolveCinemaCategoryPrice(city, category, dayType, rules);
      const seatKey = seat.studioSeatKey ?? `${seat.row}${seat.number}`;
      const normalizedPairId = seat.pairId?.includes(":")
        ? seat.pairId.split(":").slice(1).join(":")
        : (seat.pairId ?? undefined);

      return {
        id: seat.id,
        seatKey,
        sectionId: seat.sectionId,
        row: seat.row,
        number: seat.number,
        indexFromScreen: Math.round(seat.y),
        isStepFree: rowStepFreeMap.get(seat.row) ?? false,
        x: seat.x,
        category,
        pairId: normalizedPairId,
        status: mapCinemaSeatDisplayStatus(seat.status, heldSet.has(seat.id)),
        unitPrice,
        displayPrice,
      };
    });

    return {
      showtimeId: showtime.id,
      eventId: showtime.eventId,
      city,
      cinema: {
        id: showtime.studio.cinema.id,
        slug: showtime.studio.cinema.slug,
        name: showtime.studio.cinema.name,
        address: showtime.studio.cinema.address,
      },
      movie: {
        id: showtime.movie.id,
        slug: showtime.movie.slug,
        title: showtime.movie.title,
        synopsis: showtime.movie.synopsis,
        genre: showtime.movie.genre,
        durationMinutes: showtime.movie.durationMinutes,
        ageRating: mapPrismaAgeRating(showtime.movie.ageRating),
        posterUrl: showtime.movie.posterUrl,
        trailerUrl: showtime.movie.trailerUrl,
        releaseYear: showtime.movie.releaseYear,
      },
      studio: {
        id: showtime.studio.id,
        name: showtime.studio.name,
        studioType: mapPrismaStudioType(showtime.studio.studioType),
        layout,
      },
      startAt: showtime.startAt.toISOString(),
      endAt: showtime.endAt.toISOString(),
      dateWib: toWibDateKey(showtime.startAt),
      timeWib: formatWibTime(showtime.startAt),
      dayType,
      serviceFee: showtime.serviceFee,
      maxSeatsPerBooking: getEnv().MAX_SEATS_PER_BOOKING,
      categoryPrices,
      seats,
      serverTime: new Date().toISOString(),
    };
  }
}
