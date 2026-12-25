import {
  AgeRating as PrismaAgeRating,
  CinemaSeatCategory as PrismaCinemaSeatCategory,
  City as PrismaCity,
  DayType as PrismaDayType,
  EventType,
  Prisma,
  PrismaClient,
  SeatStatus,
  StudioType as PrismaStudioType,
} from "@prisma/client";
import {
  buildStudioLayoutFromConfig,
  createPremiereStudioTemplate,
  createRegularStudioTemplate,
  DEFAULT_CINEMA_HOLIDAYS_ID,
  DEFAULT_CINEMA_PRICING_RULES,
  DEFAULT_CINEMA_SERVICE_FEE,
  resolveCinemaSeatUnitPrice,
  resolveDayType,
  type Category,
  type City,
  type DayType,
  type StudioLayout,
} from "@pulse/shared";

const CITY_TO_PRISMA: Record<City, PrismaCity> = {
  surabaya: PrismaCity.SURABAYA,
  jakarta: PrismaCity.JAKARTA,
};

const CATEGORY_TO_PRISMA: Record<Category, PrismaCinemaSeatCategory> = {
  regular: PrismaCinemaSeatCategory.REGULAR,
  sweetbox: PrismaCinemaSeatCategory.SWEETBOX,
  premiere: PrismaCinemaSeatCategory.PREMIERE,
  wheelchair: PrismaCinemaSeatCategory.WHEELCHAIR,
};

const DAY_TYPE_TO_PRISMA: Record<DayType, PrismaDayType> = {
  mon_thu: PrismaDayType.MON_THU,
  fri: PrismaDayType.FRI,
  weekend_holiday: PrismaDayType.WEEKEND_HOLIDAY,
};

const CATEGORY_META: Record<Category, { label: string; color: string }> = {
  regular: { label: "Reguler", color: "#9B1C2E" },
  sweetbox: { label: "Sweetbox", color: "#E11D48" },
  premiere: { label: "Premiere", color: "#8B5A2B" },
  wheelchair: { label: "Kursi Roda", color: "#38BDF8" },
};

const CINEMA_LOCATIONS: ReadonlyArray<{
  slug: string;
  name: string;
  city: City;
  address: string;
}> = [
  {
    slug: "pulse-cinema-surabaya-pusat",
    name: "PULSE Cinema Surabaya Pusat",
    city: "surabaya",
    address: "Jl. Tunjungan Monolit No. 88, Genteng, Surabaya Pusat",
  },
  {
    slug: "pulse-cinema-surabaya-barat",
    name: "PULSE Cinema Surabaya Barat",
    city: "surabaya",
    address: "Jl. HR Muhammad Distrik Barat No. 42, Dukuh Pakis, Surabaya Barat",
  },
  {
    slug: "pulse-cinema-jakarta-selatan",
    name: "PULSE Cinema Jakarta Selatan",
    city: "jakarta",
    address: "Jl. Kemang Raya No. 108, Mampang Prapatan, Jakarta Selatan",
  },
  {
    slug: "pulse-cinema-jakarta-pusat",
    name: "PULSE Cinema Jakarta Pusat",
    city: "jakarta",
    address: "Jl. MH Thamrin No. 27, Menteng, Jakarta Pusat",
  },
];

const CINEMA_MOVIES: ReadonlyArray<{
  slug: string;
  title: string;
  synopsis: string;
  genre: string;
  durationMinutes: number;
  ageRating: PrismaAgeRating;
  posterUrl: string;
  releaseYear: number;
}> = [
  {
    slug: "lentera-langit-nusantara",
    title: "Lentera Langit Nusantara",
    synopsis:
      "Petualangan animasi hangat seorang pengrajin lentera muda yang melintasi kepulauan untuk menyalakan kembali mercusuar bintang sebelum musim hujan tiba.",
    genre: "Animasi · Keluarga",
    durationMinutes: 108,
    ageRating: PrismaAgeRating.SU,
    posterUrl: "/images/event-banner.jpg",
    releaseYear: 2027,
  },
  {
    slug: "frekuensi-senja",
    title: "Frekuensi Senja",
    synopsis:
      "Dua insinyur akustik di Jakarta dan Surabaya menangkap sinyal radio misterius dari masa depan yang hanya muncul saat matahari terbenam.",
    genre: "Sci-Fi · Drama",
    durationMinutes: 124,
    ageRating: PrismaAgeRating.R13,
    posterUrl: "/images/venue-stage.jpg",
    releaseYear: 2027,
  },
  {
    slug: "nocturne-garis-merah",
    title: "Nocturne: Garis Merah",
    synopsis:
      "Seorang detektif forensik audio memburu pembobol brankas berantai di kota pelabuhan lewat rekaman gema ruangan yang tersisa di lokasi kejadian.",
    genre: "Thriller · Misteri",
    durationMinutes: 132,
    ageRating: PrismaAgeRating.D17,
    posterUrl: "/images/artist-sora-void.jpg",
    releaseYear: 2027,
  },
  {
    slug: "monolit-tengah-malam",
    title: "Monolit Tengah Malam",
    synopsis:
      "Drama neo-noir psikologis tentang seorang arsitek suara yang merancang gedung konser bawah tanah dan terjebak dalam konspirasi para pendana misterius.",
    genre: "Neo-Noir · Psikologis",
    durationMinutes: 138,
    ageRating: PrismaAgeRating.D21,
    posterUrl: "/images/artist-kira-vex.jpg",
    releaseYear: 2027,
  },
];

// Schedule dates span Mon–Thu (2027-01-14 Thu), Fri (2027-01-15 Fri), Weekend (2027-01-16 Sat)
const SHOWTIME_SLOTS: ReadonlyArray<{
  code: string;
  dateWib: string;
  timeWib: string;
  studioType: "regular" | "premiere";
  movieSlug: string;
}> = [
  {
    code: "thu-reg-1",
    dateWib: "2027-01-14",
    timeWib: "14:30",
    studioType: "regular",
    movieSlug: "frekuensi-senja",
  },
  {
    code: "thu-reg-2",
    dateWib: "2027-01-14",
    timeWib: "19:15",
    studioType: "regular",
    movieSlug: "nocturne-garis-merah",
  },
  {
    code: "thu-prem-1",
    dateWib: "2027-01-14",
    timeWib: "20:00",
    studioType: "premiere",
    movieSlug: "monolit-tengah-malam",
  },
  {
    code: "fri-reg-1",
    dateWib: "2027-01-15",
    timeWib: "16:00",
    studioType: "regular",
    movieSlug: "lentera-langit-nusantara",
  },
  {
    code: "fri-prem-1",
    dateWib: "2027-01-15",
    timeWib: "19:30",
    studioType: "premiere",
    movieSlug: "nocturne-garis-merah",
  },
  {
    code: "sat-reg-1",
    dateWib: "2027-01-16",
    timeWib: "13:30",
    studioType: "regular",
    movieSlug: "lentera-langit-nusantara",
  },
  {
    code: "sat-reg-2",
    dateWib: "2027-01-16",
    timeWib: "18:45",
    studioType: "regular",
    movieSlug: "monolit-tengah-malam",
  },
  {
    code: "sat-prem-1",
    dateWib: "2027-01-16",
    timeWib: "20:15",
    studioType: "premiere",
    movieSlug: "frekuensi-senja",
  },
];

function wibToUtcDate(dateWib: string, timeWib: string): Date {
  return new Date(`${dateWib}T${timeWib}:00+07:00`);
}

export async function seedCinemaData(prisma: PrismaClient) {
  // 1. Holidays (configurable national holidays)
  for (const h of DEFAULT_CINEMA_HOLIDAYS_ID) {
    await prisma.holiday.upsert({
      where: { date: h.date },
      update: { name: h.name },
      create: { date: h.date, name: h.name },
    });
  }
  const holidaySet = new Set(DEFAULT_CINEMA_HOLIDAYS_ID.map((h) => h.date));

  // 2. Pricing rules (exact PRD Section 4 Surabaya & Jakarta table)
  for (const rule of DEFAULT_CINEMA_PRICING_RULES) {
    await prisma.cinemaPricingRule.upsert({
      where: {
        city_category_dayType: {
          city: CITY_TO_PRISMA[rule.city],
          category: CATEGORY_TO_PRISMA[rule.category],
          dayType: DAY_TYPE_TO_PRISMA[rule.dayType],
        },
      },
      update: { price: rule.price },
      create: {
        city: CITY_TO_PRISMA[rule.city],
        category: CATEGORY_TO_PRISMA[rule.category],
        dayType: DAY_TYPE_TO_PRISMA[rule.dayType],
        price: rule.price,
      },
    });
  }

  // 3. Movies (all 4 LSF ratings: SU, 13+, 17+, 21+)
  const moviesBySlug = new Map<
    string,
    { id: string; title: string; durationMinutes: number; posterUrl: string; synopsis: string }
  >();
  for (const m of CINEMA_MOVIES) {
    const movie = await prisma.movie.upsert({
      where: { slug: m.slug },
      update: {
        title: m.title,
        synopsis: m.synopsis,
        genre: m.genre,
        durationMinutes: m.durationMinutes,
        ageRating: m.ageRating,
        posterUrl: m.posterUrl,
        releaseYear: m.releaseYear,
      },
      create: {
        slug: m.slug,
        title: m.title,
        synopsis: m.synopsis,
        genre: m.genre,
        durationMinutes: m.durationMinutes,
        ageRating: m.ageRating,
        posterUrl: m.posterUrl,
        releaseYear: m.releaseYear,
      },
    });
    moviesBySlug.set(movie.slug, movie);
  }

  // 4. Cinemas & config-driven Studios (Reguler 194 seats + Premiere 40 recliners)
  let showtimeCount = 0;
  let totalCinemaSeats = 0;

  for (const loc of CINEMA_LOCATIONS) {
    const cinema = await prisma.cinema.upsert({
      where: { slug: loc.slug },
      update: {
        name: loc.name,
        city: CITY_TO_PRISMA[loc.city],
        address: loc.address,
      },
      create: {
        slug: loc.slug,
        name: loc.name,
        city: CITY_TO_PRISMA[loc.city],
        address: loc.address,
      },
    });

    const regStudioId = `std_${loc.slug}_reg1`;
    const premStudioId = `std_${loc.slug}_prem1`;

    const regLayout = buildStudioLayoutFromConfig(
      createRegularStudioTemplate(regStudioId, cinema.id, "Studio 1 Reguler"),
    );
    const premLayout = buildStudioLayoutFromConfig(
      createPremiereStudioTemplate(premStudioId, cinema.id, "Studio Premiere 1"),
    );

    const regStudio = await prisma.studio.upsert({
      where: { cinemaId_name: { cinemaId: cinema.id, name: "Studio 1 Reguler" } },
      update: {
        studioType: PrismaStudioType.REGULAR,
        layoutConfig: regLayout as unknown as Prisma.InputJsonValue,
      },
      create: {
        id: regStudioId,
        cinemaId: cinema.id,
        name: "Studio 1 Reguler",
        studioType: PrismaStudioType.REGULAR,
        layoutConfig: regLayout as unknown as Prisma.InputJsonValue,
      },
    });

    const premStudio = await prisma.studio.upsert({
      where: { cinemaId_name: { cinemaId: cinema.id, name: "Studio Premiere 1" } },
      update: {
        studioType: PrismaStudioType.PREMIERE,
        layoutConfig: premLayout as unknown as Prisma.InputJsonValue,
      },
      create: {
        id: premStudioId,
        cinemaId: cinema.id,
        name: "Studio Premiere 1",
        studioType: PrismaStudioType.PREMIERE,
        layoutConfig: premLayout as unknown as Prisma.InputJsonValue,
      },
    });

    // 5. Showtimes bridged 1-to-1 to Event (type=CINEMA) with seats derived strictly from Studio.layoutConfig
    for (const slot of SHOWTIME_SLOTS) {
      const movie = moviesBySlug.get(slot.movieSlug)!;
      const studio = slot.studioType === "regular" ? regStudio : premStudio;
      const layout: StudioLayout = slot.studioType === "regular" ? regLayout : premLayout;

      const startAt = wibToUtcDate(slot.dateWib, slot.timeWib);
      const endAt = new Date(startAt.getTime() + movie.durationMinutes * 60_000);
      const dayType = resolveDayType(startAt, holidaySet);
      const eventSlug = `cinema-${loc.slug}-${slot.code}`;
      const showtimeId = `st_${loc.slug}_${slot.code}`;

      const bridgedEvent = await prisma.event.upsert({
        where: { slug: eventSlug },
        update: {
          type: EventType.CINEMA,
          title: movie.title,
          venue: `${cinema.name} · ${studio.name}`,
          startAt,
          endAt,
          description: movie.synopsis,
          bannerUrl: movie.posterUrl,
          published: true,
        },
        create: {
          slug: eventSlug,
          type: EventType.CINEMA,
          title: movie.title,
          venue: `${cinema.name} · ${studio.name}`,
          startAt,
          endAt,
          description: movie.synopsis,
          bannerUrl: movie.posterUrl,
          published: true,
        },
      });

      await prisma.showtime.upsert({
        where: { eventId: bridgedEvent.id },
        update: {
          studioId: studio.id,
          movieId: movie.id,
          startAt,
          endAt,
          dayType: DAY_TYPE_TO_PRISMA[dayType],
          serviceFee: DEFAULT_CINEMA_SERVICE_FEE,
        },
        create: {
          id: showtimeId,
          eventId: bridgedEvent.id,
          studioId: studio.id,
          movieId: movie.id,
          startAt,
          endAt,
          dayType: DAY_TYPE_TO_PRISMA[dayType],
          serviceFee: DEFAULT_CINEMA_SERVICE_FEE,
        },
      });
      showtimeCount += 1;

      const existingSeatCount = await prisma.eventSeat.count({
        where: { section: { eventId: bridgedEvent.id } },
      });

      if (existingSeatCount === 0) {
        const categoriesInLayout = Array.from(
          new Set(layout.rows.flatMap((row) => row.seats.map((s) => s.category))),
        );

        const sectionIdByCategory = new Map<Category, string>();
        for (const cat of categoriesInLayout) {
          const unitPrice = resolveCinemaSeatUnitPrice(loc.city, cat, dayType);
          const meta = CATEGORY_META[cat];
          const sec = await prisma.section.create({
            data: {
              eventId: bridgedEvent.id,
              name: meta.label,
              price: unitPrice,
              color: meta.color,
            },
          });
          sectionIdByCategory.set(cat, sec.id);
        }

        const isSampleShowcaseShowtime =
          loc.slug === "pulse-cinema-surabaya-pusat" && slot.code === "thu-reg-1";
        const sampleSoldKeys = new Set(["E7", "E8", "F7", "F8"]);
        const sampleDisabledKeys = new Set(["A1", "A16"]);

        const seatRows: Prisma.EventSeatCreateManyInput[] = [];
        for (const row of layout.rows) {
          for (const seat of row.seats) {
            const sectionId = sectionIdByCategory.get(seat.category)!;
            let status: SeatStatus = SeatStatus.AVAILABLE;
            if (isSampleShowcaseShowtime) {
              if (sampleSoldKeys.has(seat.id)) status = SeatStatus.SOLD;
              else if (sampleDisabledKeys.has(seat.id)) status = SeatStatus.BLOCKED;
            }
            seatRows.push({
              sectionId,
              row: row.label,
              number: seat.number,
              x: seat.x,
              y: row.indexFromScreen,
              status,
              category: CATEGORY_TO_PRISMA[seat.category],
              pairId: seat.pairId ? `${bridgedEvent.id}:${seat.pairId}` : null,
              studioSeatKey: seat.id,
            });
          }
        }

        await prisma.eventSeat.createMany({
          data: seatRows,
          skipDuplicates: true,
        });
        totalCinemaSeats += seatRows.length;
      } else {
        totalCinemaSeats += existingSeatCount;
      }
    }
  }

  return {
    cinemas: CINEMA_LOCATIONS.length,
    movies: CINEMA_MOVIES.length,
    showtimes: showtimeCount,
    totalCinemaSeats,
  };
}
