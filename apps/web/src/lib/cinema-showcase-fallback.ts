import {
  buildCategoryPriceMap,
  buildStudioLayoutFromConfig,
  CITIES,
  createPremiereStudioTemplate,
  createRegularStudioTemplate,
  DEFAULT_CINEMA_HOLIDAYS_ID,
  DEFAULT_CINEMA_PRICING_RULES,
  DEFAULT_CINEMA_SERVICE_FEE,
  formatWibTime,
  MAX_SEATS_PER_BOOKING,
  resolveCinemaCategoryPrice,
  resolveCinemaSeatUnitPrice,
  resolveDayType,
  toWibDateKey,
  type Category,
  type CinemaCatalogResponse,
  type CinemaLocationDto,
  type CinemaMovieDto,
  type CinemaSeatStatus,
  type CinemaShowtimeDto,
  type CinemaShowtimeSeatDto,
  type CinemaShowtimeSeatsSnapshot,
  type City,
  type StudioLayout,
  type StudioType,
} from "@pulse/shared";

const SHOWCASE_CINEMAS: ReadonlyArray<{
  id: string;
  slug: string;
  name: string;
  city: City;
  address: string;
}> = [
  {
    id: "cin_pulse-cinema-surabaya-pusat",
    slug: "pulse-cinema-surabaya-pusat",
    name: "PULSE Cinema Surabaya Pusat",
    city: "surabaya",
    address: "Jl. Tunjungan Monolit No. 88, Genteng, Surabaya Pusat",
  },
  {
    id: "cin_pulse-cinema-surabaya-barat",
    slug: "pulse-cinema-surabaya-barat",
    name: "PULSE Cinema Surabaya Barat",
    city: "surabaya",
    address: "Jl. HR Muhammad Distrik Barat No. 42, Dukuh Pakis, Surabaya Barat",
  },
  {
    id: "cin_pulse-cinema-jakarta-selatan",
    slug: "pulse-cinema-jakarta-selatan",
    name: "PULSE Cinema Jakarta Selatan",
    city: "jakarta",
    address: "Jl. Kemang Raya No. 108, Mampang Prapatan, Jakarta Selatan",
  },
  {
    id: "cin_pulse-cinema-jakarta-pusat",
    slug: "pulse-cinema-jakarta-pusat",
    name: "PULSE Cinema Jakarta Pusat",
    city: "jakarta",
    address: "Jl. MH Thamrin No. 27, Menteng, Jakarta Pusat",
  },
];

const SHOWCASE_MOVIES: ReadonlyArray<CinemaMovieDto> = [
  {
    id: "mov_lentera-langit-nusantara",
    slug: "lentera-langit-nusantara",
    title: "Lentera Langit Nusantara",
    synopsis:
      "Petualangan animasi hangat seorang pengrajin lentera muda yang melintasi kepulauan untuk menyalakan kembali mercusuar bintang sebelum musim hujan tiba.",
    genre: "Animasi · Keluarga",
    durationMinutes: 108,
    ageRating: "SU",
    posterUrl: "/images/poster-lentera-langit.jpg",
    trailerUrl: null,
    releaseYear: 2027,
  },
  {
    id: "mov_frekuensi-senja",
    slug: "frekuensi-senja",
    title: "Frekuensi Senja",
    synopsis:
      "Dua insinyur akustik di Jakarta dan Surabaya menangkap sinyal radio misterius dari masa depan yang hanya muncul saat matahari terbenam.",
    genre: "Sci-Fi · Drama",
    durationMinutes: 124,
    ageRating: "13+",
    posterUrl: "/images/poster-frekuensi-senja.jpg",
    trailerUrl: null,
    releaseYear: 2027,
  },
  {
    id: "mov_nocturne-garis-merah",
    slug: "nocturne-garis-merah",
    title: "Nocturne: Garis Merah",
    synopsis:
      "Seorang detektif forensik audio memburu pembobol brankas berantai di kota pelabuhan lewat rekaman gema ruangan yang tersisa di lokasi kejadian.",
    genre: "Thriller · Misteri",
    durationMinutes: 132,
    ageRating: "17+",
    posterUrl: "/images/poster-nocturne-garis-merah.jpg",
    trailerUrl: null,
    releaseYear: 2027,
  },
  {
    id: "mov_monolit-tengah-malam",
    slug: "monolit-tengah-malam",
    title: "Monolit Tengah Malam",
    synopsis:
      "Drama neo-noir psikologis tentang seorang arsitek suara yang merancang gedung konser bawah tanah dan terjebak dalam konspirasi para pendana misterius.",
    genre: "Neo-Noir · Psikologis",
    durationMinutes: 138,
    ageRating: "21+",
    posterUrl: "/images/poster-monolit-tengah-malam.jpg",
    trailerUrl: null,
    releaseYear: 2027,
  },
];

const SHOWCASE_SLOTS: ReadonlyArray<{
  code: string;
  dateWib: string;
  timeWib: string;
  studioType: StudioType;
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

const HOLIDAY_SET = new Set(DEFAULT_CINEMA_HOLIDAYS_ID.map((h) => h.date));

function buildStudioPair(
  cinemaId: string,
  cinemaSlug: string,
): {
  regular: StudioLayout;
  premiere: StudioLayout;
} {
  return {
    regular: buildStudioLayoutFromConfig(
      createRegularStudioTemplate(`std_${cinemaSlug}_reg1`, cinemaId, "Studio 1 Reguler"),
    ),
    premiere: buildStudioLayoutFromConfig(
      createPremiereStudioTemplate(`std_${cinemaSlug}_prem1`, cinemaId, "Studio Premiere 1"),
    ),
  };
}

export function getShowcaseCinemaCatalog(city?: City, date?: string): CinemaCatalogResponse {
  const cinemasFiltered = city ? SHOWCASE_CINEMAS.filter((c) => c.city === city) : SHOWCASE_CINEMAS;

  const cinemas: CinemaLocationDto[] = [];
  const showtimes: CinemaShowtimeDto[] = [];

  for (const loc of cinemasFiltered) {
    const studios = buildStudioPair(loc.id, loc.slug);
    const regCount = studios.regular.rows.reduce((sum, r) => sum + r.seats.length, 0);
    const premCount = studios.premiere.rows.reduce((sum, r) => sum + r.seats.length, 0);

    cinemas.push({
      id: loc.id,
      slug: loc.slug,
      name: loc.name,
      city: loc.city,
      address: loc.address,
      studios: [
        {
          id: studios.regular.id,
          cinemaId: loc.id,
          name: "Studio 1 Reguler",
          studioType: "regular",
          totalSeats: regCount,
        },
        {
          id: studios.premiere.id,
          cinemaId: loc.id,
          name: "Studio Premiere 1",
          studioType: "premiere",
          totalSeats: premCount,
        },
      ],
    });

    for (const slot of SHOWCASE_SLOTS) {
      if (date && slot.dateWib !== date) continue;
      const movie = SHOWCASE_MOVIES.find((m) => m.slug === slot.movieSlug)!;
      const startAt = new Date(`${slot.dateWib}T${slot.timeWib}:00+07:00`);
      const endAt = new Date(startAt.getTime() + movie.durationMinutes * 60_000);
      const dayType = resolveDayType(startAt, HOLIDAY_SET);
      const baseCat: Category = slot.studioType === "premiere" ? "premiere" : "regular";
      const minPrice = resolveCinemaCategoryPrice(loc.city, baseCat, dayType);
      const studioLayout = slot.studioType === "regular" ? studios.regular : studios.premiere;
      const totalSeats = slot.studioType === "regular" ? regCount : premCount;
      const isSample = loc.slug === "pulse-cinema-surabaya-pusat" && slot.code === "thu-reg-1";

      showtimes.push({
        id: `st_${loc.slug}_${slot.code}`,
        eventId: `evt_cinema_${loc.slug}_${slot.code}`,
        cinemaId: loc.id,
        cinemaName: loc.name,
        city: loc.city,
        studioId: studioLayout.id,
        studioName: studioLayout.name ?? "Studio 1",
        studioType: slot.studioType,
        movieId: movie.id,
        movieSlug: movie.slug,
        movieTitle: movie.title,
        ageRating: movie.ageRating,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        dateWib: toWibDateKey(startAt),
        timeWib: formatWibTime(startAt),
        dayType,
        serviceFee: DEFAULT_CINEMA_SERVICE_FEE,
        minPrice,
        totalSeats,
        availableSeats: isSample ? totalSeats - 6 : totalSeats,
      });
    }
  }

  return {
    cities: CITIES,
    selectedCity: city ?? null,
    cinemas,
    movies: [...SHOWCASE_MOVIES],
    showtimes,
    pricingRules: city
      ? DEFAULT_CINEMA_PRICING_RULES.filter((r) => r.city === city)
      : [...DEFAULT_CINEMA_PRICING_RULES],
    holidays: [...DEFAULT_CINEMA_HOLIDAYS_ID],
    serverTime: new Date().toISOString(),
  };
}

export function getShowcaseCinemaShowtimeSeats(
  showtimeId: string,
): CinemaShowtimeSeatsSnapshot | null {
  for (const loc of SHOWCASE_CINEMAS) {
    const studios = buildStudioPair(loc.id, loc.slug);
    for (const slot of SHOWCASE_SLOTS) {
      const id = `st_${loc.slug}_${slot.code}`;
      if (id !== showtimeId) continue;

      const movie = SHOWCASE_MOVIES.find((m) => m.slug === slot.movieSlug)!;
      const layout = slot.studioType === "regular" ? studios.regular : studios.premiere;
      const startAt = new Date(`${slot.dateWib}T${slot.timeWib}:00+07:00`);
      const endAt = new Date(startAt.getTime() + movie.durationMinutes * 60_000);
      const dayType = resolveDayType(startAt, HOLIDAY_SET);
      const categoryPrices = buildCategoryPriceMap(loc.city, dayType);
      const isSample = loc.slug === "pulse-cinema-surabaya-pusat" && slot.code === "thu-reg-1";
      const sampleSold = new Set(["E7", "E8", "F7", "F8"]);
      const sampleDisabled = new Set(["A1", "A16"]);

      const seats: CinemaShowtimeSeatDto[] = [];
      for (const row of layout.rows) {
        for (const s of row.seats) {
          let status: CinemaSeatStatus = "available";
          if (isSample) {
            if (sampleSold.has(s.id)) status = "sold";
            else if (sampleDisabled.has(s.id)) status = "disabled";
          }
          seats.push({
            id: `${id}_${s.id}`,
            seatKey: s.id,
            sectionId: `sec_${id}_${s.category}`,
            row: row.label,
            number: s.number,
            indexFromScreen: row.indexFromScreen,
            isStepFree: Boolean(row.isStepFree),
            x: s.x,
            category: s.category,
            pairId: s.pairId,
            status,
            unitPrice: resolveCinemaSeatUnitPrice(loc.city, s.category, dayType),
            displayPrice: resolveCinemaCategoryPrice(loc.city, s.category, dayType),
          });
        }
      }

      return {
        showtimeId: id,
        eventId: `evt_cinema_${loc.slug}_${slot.code}`,
        city: loc.city,
        cinema: {
          id: loc.id,
          slug: loc.slug,
          name: loc.name,
          address: loc.address,
        },
        movie,
        studio: {
          id: layout.id,
          name: layout.name ?? "Studio 1",
          studioType: slot.studioType,
          layout,
        },
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        dateWib: toWibDateKey(startAt),
        timeWib: formatWibTime(startAt),
        dayType,
        serviceFee: DEFAULT_CINEMA_SERVICE_FEE,
        maxSeatsPerBooking: MAX_SEATS_PER_BOOKING,
        categoryPrices,
        seats,
        serverTime: new Date().toISOString(),
      };
    }
  }
  return null;
}
