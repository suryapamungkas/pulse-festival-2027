import { MAX_SEATS_PER_BOOKING } from "./constants";

export type City = "surabaya" | "jakarta";
export type Category = "regular" | "sweetbox" | "premiere" | "wheelchair";
export type CinemaSeatStatus = "available" | "locked" | "sold" | "disabled";
export type DayType = "mon_thu" | "fri" | "weekend_holiday";
export type AgeRating = "SU" | "13+" | "17+" | "21+";
export type StudioType = "regular" | "premiere";
export type ViewingComfortLabel = "Dekat layar" | "Nyaman" | "Jauh";

export const CITIES: ReadonlyArray<{ id: City; label: string }> = [
  { id: "surabaya", label: "Surabaya" },
  { id: "jakarta", label: "Jakarta" },
] as const;

export const AGE_RATINGS = {
  SU: "SU",
  R13: "13+",
  D17: "17+",
  D21: "21+",
} as const;

export const DEFAULT_CINEMA_SERVICE_FEE = 0 as const;

export interface StudioScreenSpec {
  width: number;
  aspect: number;
  bottomY: number;
}

export interface StudioLayoutSeat {
  id: string;
  number: number;
  x: number;
  category: Category;
  pairId?: string;
}

export interface StudioLayoutRow {
  label: string;
  indexFromScreen: number;
  isStepFree?: boolean;
  seats: StudioLayoutSeat[];
}

export interface StudioLayout {
  id: string;
  cinemaId: string;
  name?: string;
  studioType?: StudioType;
  screen: StudioScreenSpec;
  firstRowDistance: number;
  rowPitch: number;
  seatWidth?: number;
  aisleWidth?: number;
  riser: number;
  rows: StudioLayoutRow[];
}

export interface SeatState {
  showtimeId: string;
  seatId: string;
  status: CinemaSeatStatus;
  lockedByMe?: boolean;
  lockExpiresAt?: string;
}

export interface StudioLayoutTemplateConfig {
  id: string;
  cinemaId: string;
  name: string;
  studioType: StudioType;
  screen: StudioScreenSpec;
  firstRowDistance: number;
  rowPitch: number;
  seatWidth: number;
  aisleWidth: number;
  riser: number;
  rowLabels: string[];
  seatsPerRow: number;
  defaultCategory: Exclude<Category, "wheelchair" | "sweetbox">;
  backRowSweetbox?: boolean;
  wheelchairSpaces?: number;
  wheelchairRowLabel?: string;
}

export interface CinemaPricingRuleDto {
  city: City;
  category: Category;
  dayType: DayType;
  /** Integer Rupiah. For sweetbox, stored as per-pair price matching PRD Section 4. */
  price: number;
}

export interface CinemaHolidayDto {
  date: string; // YYYY-MM-DD in Asia/Jakarta (WIB)
  name: string;
}

export interface CinemaStudioSummaryDto {
  id: string;
  cinemaId: string;
  name: string;
  studioType: StudioType;
  totalSeats: number;
}

export interface CinemaLocationDto {
  id: string;
  slug: string;
  name: string;
  city: City;
  address: string;
  studios: CinemaStudioSummaryDto[];
}

export interface CinemaMovieDto {
  id: string;
  slug: string;
  title: string;
  synopsis: string;
  genre: string;
  durationMinutes: number;
  ageRating: AgeRating;
  posterUrl: string;
  trailerUrl: string | null;
  releaseYear: number;
}

export interface CinemaShowtimeDto {
  id: string;
  eventId: string;
  cinemaId: string;
  cinemaName: string;
  city: City;
  studioId: string;
  studioName: string;
  studioType: StudioType;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  ageRating: AgeRating;
  startAt: string;
  endAt: string;
  dateWib: string;
  timeWib: string;
  dayType: DayType;
  serviceFee: number;
  minPrice: number;
  totalSeats: number;
  availableSeats: number;
}

export interface AdminShowtimeItem {
  id: string;
  eventId: string;
  movieTitle: string;
  ageRating: AgeRating;
  cinemaName: string;
  city: City;
  studioName: string;
  studioType: StudioType;
  startAt: string;
  dateWib: string;
  timeWib: string;
  dayType: DayType;
  totalSeats: number;
  soldSeats: number;
  bookingsCount: number;
}

export interface CinemaCatalogResponse {
  cities: ReadonlyArray<{ id: City; label: string }>;
  selectedCity: City | null;
  cinemas: CinemaLocationDto[];
  movies: CinemaMovieDto[];
  showtimes: CinemaShowtimeDto[];
  pricingRules: CinemaPricingRuleDto[];
  holidays: CinemaHolidayDto[];
  serverTime: string;
}

export interface CinemaShowtimeSeatDto {
  id: string; // EventSeat.id used for locking & Socket.IO
  seatKey: string; // Layout key matching StudioLayoutSeat.id (e.g. "C8", "L1", "W1")
  sectionId: string;
  row: string;
  number: number;
  indexFromScreen: number;
  isStepFree: boolean;
  x: number; // metric X in meters (0 = studio center)
  category: Category;
  pairId?: string;
  status: CinemaSeatStatus;
  /** Server-calculated unit price per EventSeat (for sweetbox, pairPrice / 2). */
  unitPrice: number;
  /** Display price matching PRD Section 4 (for sweetbox, full per-pair price). */
  displayPrice: number;
}

export interface CinemaShowtimeSeatsSnapshot {
  showtimeId: string;
  eventId: string;
  city: City;
  cinema: {
    id: string;
    slug: string;
    name: string;
    address: string;
  };
  movie: CinemaMovieDto;
  studio: {
    id: string;
    name: string;
    studioType: StudioType;
    layout: StudioLayout;
  };
  startAt: string;
  endAt: string;
  dateWib: string;
  timeWib: string;
  dayType: DayType;
  serviceFee: number;
  maxSeatsPerBooking: number;
  categoryPrices: Record<Category, number>;
  seats: CinemaShowtimeSeatDto[];
  serverTime: string;
}

export interface SeatViewingComfort {
  distanceMeters: number;
  viewingAngleDeg: number;
  label: ViewingComfortLabel;
}

// Configurable Indonesian national holidays (WIB YYYY-MM-DD) for 2026–2027 seed & fallback
export const DEFAULT_CINEMA_HOLIDAYS_ID: ReadonlyArray<CinemaHolidayDto> = [
  { date: "2026-12-25", name: "Hari Raya Natal" },
  { date: "2027-01-01", name: "Tahun Baru 2027 Masehi" },
  { date: "2027-01-06", name: "Isra Mikraj Nabi Muhammad SAW" },
  { date: "2027-02-06", name: "Tahun Baru Imlek 2578 Kongzili" },
  { date: "2027-03-09", name: "Hari Suci Nyepi Tahun Baru Saka 1949" },
  { date: "2027-03-10", name: "Hari Raya Idulfitri 1448 H (Hari 1)" },
  { date: "2027-03-11", name: "Hari Raya Idulfitri 1448 H (Hari 2)" },
  { date: "2027-03-26", name: "Wafat Yesus Kristus" },
  { date: "2027-05-01", name: "Hari Buruh Internasional" },
  { date: "2027-05-06", name: "Kenaikan Yesus Kristus" },
  { date: "2027-05-17", name: "Hari Raya Iduladha 1448 H" },
  { date: "2027-05-21", name: "Hari Raya Waisak 2571 BE" },
  { date: "2027-06-01", name: "Hari Lahir Pancasila" },
  { date: "2027-06-06", name: "Tahun Baru Islam 1449 H" },
  { date: "2027-08-17", name: "Hari Kemerdekaan Republik Indonesia" },
  { date: "2027-12-25", name: "Hari Raya Natal" },
];

// Dummy seed price table from PRD Section 4 (integer Rupiah; sweetbox = per pasang; wheelchair follows regular)
export const DEFAULT_CINEMA_PRICING_RULES: ReadonlyArray<CinemaPricingRuleDto> = [
  // Surabaya
  { city: "surabaya", category: "regular", dayType: "mon_thu", price: 30_000 },
  { city: "surabaya", category: "regular", dayType: "fri", price: 35_000 },
  { city: "surabaya", category: "regular", dayType: "weekend_holiday", price: 40_000 },
  { city: "surabaya", category: "wheelchair", dayType: "mon_thu", price: 30_000 },
  { city: "surabaya", category: "wheelchair", dayType: "fri", price: 35_000 },
  { city: "surabaya", category: "wheelchair", dayType: "weekend_holiday", price: 40_000 },
  { city: "surabaya", category: "sweetbox", dayType: "mon_thu", price: 80_000 },
  { city: "surabaya", category: "sweetbox", dayType: "fri", price: 90_000 },
  { city: "surabaya", category: "sweetbox", dayType: "weekend_holiday", price: 110_000 },
  { city: "surabaya", category: "premiere", dayType: "mon_thu", price: 100_000 },
  { city: "surabaya", category: "premiere", dayType: "fri", price: 125_000 },
  { city: "surabaya", category: "premiere", dayType: "weekend_holiday", price: 150_000 },
  // Jakarta
  { city: "jakarta", category: "regular", dayType: "mon_thu", price: 45_000 },
  { city: "jakarta", category: "regular", dayType: "fri", price: 55_000 },
  { city: "jakarta", category: "regular", dayType: "weekend_holiday", price: 65_000 },
  { city: "jakarta", category: "wheelchair", dayType: "mon_thu", price: 45_000 },
  { city: "jakarta", category: "wheelchair", dayType: "fri", price: 55_000 },
  { city: "jakarta", category: "wheelchair", dayType: "weekend_holiday", price: 65_000 },
  { city: "jakarta", category: "sweetbox", dayType: "mon_thu", price: 110_000 },
  { city: "jakarta", category: "sweetbox", dayType: "fri", price: 130_000 },
  { city: "jakarta", category: "sweetbox", dayType: "weekend_holiday", price: 160_000 },
  { city: "jakarta", category: "premiere", dayType: "mon_thu", price: 125_000 },
  { city: "jakarta", category: "premiere", dayType: "fri", price: 175_000 },
  { city: "jakarta", category: "premiere", dayType: "weekend_holiday", price: 200_000 },
];

const wibIsoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const wibWeekdayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
});

export function toWibDateKey(isoDate: string | Date): string {
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  return wibIsoDateFormatter.format(date);
}

/**
 * Classifies a showtime timestamp strictly in Asia/Jakarta (WIB) into:
 * - "weekend_holiday": Saturday, Sunday, or any date listed in configurable `holidayDates`
 * - "fri": Friday (when not a holiday)
 * - "mon_thu": Monday–Thursday (when not a holiday)
 */
export function resolveDayType(
  isoDate: string | Date,
  holidayDates?: ReadonlySet<string> | ReadonlyArray<string>,
): DayType {
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  const dateKey = wibIsoDateFormatter.format(date);
  const holidaySet =
    holidayDates instanceof Set
      ? holidayDates
      : holidayDates
        ? new Set(holidayDates)
        : new Set(DEFAULT_CINEMA_HOLIDAYS_ID.map((h) => h.date));

  if (holidaySet.has(dateKey)) {
    return "weekend_holiday";
  }

  const weekday = wibWeekdayFormatter.format(date);
  if (weekday === "Sat" || weekday === "Sun") {
    return "weekend_holiday";
  }
  if (weekday === "Fri") {
    return "fri";
  }
  return "mon_thu";
}

/**
 * Resolves the display tariff from pricing rules (PRD Section 4):
 * - wheelchair follows regular when explicit wheelchair rule is absent
 * - sweetbox returns the full per-pair price (e.g. Rp 80.000)
 */
export function resolveCinemaCategoryPrice(
  city: City,
  category: Category,
  dayType: DayType,
  rules: ReadonlyArray<CinemaPricingRuleDto> = DEFAULT_CINEMA_PRICING_RULES,
): number {
  const direct = rules.find(
    (r) => r.city === city && r.category === category && r.dayType === dayType,
  );
  if (direct) return direct.price;

  if (category === "wheelchair") {
    const reg = rules.find(
      (r) => r.city === city && r.category === "regular" && r.dayType === dayType,
    );
    if (reg) return reg.price;
  }

  throw new Error(`Missing cinema pricing rule for ${city}/${category}/${dayType}`);
}

/**
 * Resolves the per-seat price stored in BookingSeat.priceAtBook:
 * - For sweetbox (2 paired EventSeats), splits per-pair price cleanly across both seats
 *   so summing both paired seats equals the exact per-pair tariff.
 */
export function resolveCinemaSeatUnitPrice(
  city: City,
  category: Category,
  dayType: DayType,
  rules: ReadonlyArray<CinemaPricingRuleDto> = DEFAULT_CINEMA_PRICING_RULES,
): number {
  const displayPrice = resolveCinemaCategoryPrice(city, category, dayType, rules);
  if (category === "sweetbox") {
    return Math.round(displayPrice / 2);
  }
  return displayPrice;
}

export function buildCategoryPriceMap(
  city: City,
  dayType: DayType,
  rules: ReadonlyArray<CinemaPricingRuleDto> = DEFAULT_CINEMA_PRICING_RULES,
): Record<Category, number> {
  return {
    regular: resolveCinemaCategoryPrice(city, "regular", dayType, rules),
    sweetbox: resolveCinemaCategoryPrice(city, "sweetbox", dayType, rules),
    premiere: resolveCinemaCategoryPrice(city, "premiere", dayType, rules),
    wheelchair: resolveCinemaCategoryPrice(city, "wheelchair", dayType, rules),
  };
}

export function calculateCinemaBookingTotal(
  seatUnitPrices: readonly number[],
  serviceFee: number = DEFAULT_CINEMA_SERVICE_FEE,
): number {
  let subtotal = 0;
  for (let i = 0; i < seatUnitPrices.length; i++) {
    subtotal += seatUnitPrices[i] ?? 0;
  }
  return subtotal + Math.max(0, Math.round(serviceFee));
}

/**
 * Viewing comfort heuristic from PRD Section 7:
 * angle = 2 * atan(screenWidth / (2 * distance))
 * > 65° => "Dekat layar", 40°–65° => "Nyaman", < 40° => "Jauh"
 */
export function computeViewingComfort(
  screenWidthMeters: number,
  distanceMeters: number,
): SeatViewingComfort {
  const safeDistance = Math.max(0.5, distanceMeters);
  const angleRad = 2 * Math.atan(screenWidthMeters / (2 * safeDistance));
  const angleDeg = Number(((angleRad * 180) / Math.PI).toFixed(1));

  let label: ViewingComfortLabel = "Nyaman";
  if (angleDeg > 65) {
    label = "Dekat layar";
  } else if (angleDeg < 40) {
    label = "Jauh";
  }

  return {
    distanceMeters: Number(safeDistance.toFixed(1)),
    viewingAngleDeg: angleDeg,
    label,
  };
}

export function requiresAgeConfirmation(ageRating: AgeRating): boolean {
  return ageRating === "17+" || ageRating === "21+";
}

/**
 * Config-driven StudioLayout builder (FR-03):
 * Produces metric seat coordinates (1 unit = 1 meter, x=0 at studio center)
 * with center aisle, optional back-row sweetbox pairs (pairId), and step-free wheelchair spaces.
 */
export function buildStudioLayoutFromConfig(config: StudioLayoutTemplateConfig): StudioLayout {
  const rows: StudioLayoutRow[] = [];
  const halfPerSide = Math.floor(config.seatsPerRow / 2);
  const aisleHalf = config.aisleWidth / 2;
  const seatStep = config.seatWidth + 0.06; // subtle arm/clearance pitch between adjacent seats

  const wheelchairCount = config.wheelchairSpaces ?? 0;
  const rowIndexOffset = wheelchairCount > 0 ? 1 : 0;

  if (wheelchairCount > 0) {
    const wLabel = config.wheelchairRowLabel ?? "W";
    const wSeats: StudioLayoutSeat[] = [];
    const wHalf = Math.ceil(wheelchairCount / 2);
    const wSpacing = Math.max(1.1, config.seatWidth * 1.9);

    for (let i = 0; i < wheelchairCount; i++) {
      const num = i + 1;
      const isLeft = i < wHalf;
      const sideIdx = isLeft ? wHalf - 1 - i : i - wHalf;
      const x = isLeft
        ? -(aisleHalf + wSpacing * 0.55 + sideIdx * wSpacing)
        : aisleHalf + wSpacing * 0.55 + sideIdx * wSpacing;
      wSeats.push({
        id: `${wLabel}${num}`,
        number: num,
        x: Number(x.toFixed(3)),
        category: "wheelchair",
      });
    }

    rows.push({
      label: wLabel,
      indexFromScreen: 0,
      isStepFree: true,
      seats: wSeats,
    });
  }

  for (let r = 0; r < config.rowLabels.length; r++) {
    const label = config.rowLabels[r]!;
    const isBackSweetbox = Boolean(config.backRowSweetbox) && r === config.rowLabels.length - 1;
    const seats: StudioLayoutSeat[] = [];

    for (let s = 1; s <= config.seatsPerRow; s++) {
      const isLeftSide = s <= halfPerSide;
      let x: number;
      if (isLeftSide) {
        const idxFromAisle = halfPerSide - s; // 0 = closest to center aisle
        x = -(aisleHalf + config.seatWidth / 2 + idxFromAisle * seatStep);
      } else {
        const idxFromAisle = s - halfPerSide - 1; // 0 = closest to center aisle
        x = aisleHalf + config.seatWidth / 2 + idxFromAisle * seatStep;
      }

      if (isBackSweetbox) {
        const pairIndex = Math.ceil(s / 2);
        const firstNum = (pairIndex - 1) * 2 + 1;
        const secondNum = firstNum + 1;
        seats.push({
          id: `${label}${s}`,
          number: s,
          x: Number(x.toFixed(3)),
          category: "sweetbox",
          pairId: `${label}${firstNum}-${label}${secondNum}`,
        });
      } else {
        seats.push({
          id: `${label}${s}`,
          number: s,
          x: Number(x.toFixed(3)),
          category: config.defaultCategory,
        });
      }
    }

    rows.push({
      label,
      indexFromScreen: r + rowIndexOffset,
      isStepFree: false,
      seats,
    });
  }

  return {
    id: config.id,
    cinemaId: config.cinemaId,
    name: config.name,
    studioType: config.studioType,
    screen: { ...config.screen },
    firstRowDistance: config.firstRowDistance,
    rowPitch: config.rowPitch,
    seatWidth: config.seatWidth,
    aisleWidth: config.aisleWidth,
    riser: config.riser,
    rows,
  };
}

/**
 * Default PRD Section 4 & Section 7 templates (1 unit = 1 meter):
 * - Regular: 12 rows (A–L) × 16 seats with 1.2m center aisle, back row L = 8 sweetbox pairs, + 2 step-free wheelchair spaces (W1–W2)
 * - Premiere: 5 rows (A–E) × 8 recliner seats with 1.2m center aisle
 */
export function createRegularStudioTemplate(
  studioId: string,
  cinemaId: string,
  name = "Studio 1 Reguler",
): StudioLayoutTemplateConfig {
  return {
    id: studioId,
    cinemaId,
    name,
    studioType: "regular",
    screen: { width: 12, aspect: 2.39, bottomY: 1.5 },
    firstRowDistance: 5,
    rowPitch: 1.1,
    seatWidth: 0.58,
    aisleWidth: 1.2,
    riser: 0.25,
    rowLabels: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"],
    seatsPerRow: 16,
    defaultCategory: "regular",
    backRowSweetbox: true,
    wheelchairSpaces: 2,
    wheelchairRowLabel: "W",
  };
}

export function createPremiereStudioTemplate(
  studioId: string,
  cinemaId: string,
  name = "Studio Premiere 1",
): StudioLayoutTemplateConfig {
  return {
    id: studioId,
    cinemaId,
    name,
    studioType: "premiere",
    screen: { width: 9, aspect: 2.39, bottomY: 1.2 },
    firstRowDistance: 5,
    rowPitch: 1.8,
    seatWidth: 0.8,
    aisleWidth: 1.2,
    riser: 0.3,
    rowLabels: ["A", "B", "C", "D", "E"],
    seatsPerRow: 8,
    defaultCategory: "premiere",
    backRowSweetbox: false,
    wheelchairSpaces: 0,
  };
}

export interface PairAwareSeat {
  id: string;
  category: Category;
  status: CinemaSeatStatus;
  pairId?: string;
}

export interface CinemaSelectionResult {
  ok: boolean;
  nextSelectedIds: string[];
  reason?: "LIMIT" | "UNAVAILABLE" | "INCOMPLETE_PAIR";
}

/**
 * Toggles a seat (or both seats of a sweetbox pair atomically per FR-11 & AC-07)
 * while enforcing configurable maxSeats (default 6, sweetbox pair counts as 2 seats).
 */
export function toggleCinemaSeatSelection(
  currentSelectedIds: readonly string[],
  targetSeatId: string,
  allSeats: ReadonlyArray<PairAwareSeat>,
  maxSeats: number = MAX_SEATS_PER_BOOKING,
): CinemaSelectionResult {
  const target = allSeats.find((s) => s.id === targetSeatId);
  if (!target) {
    return { ok: false, nextSelectedIds: [...currentSelectedIds], reason: "UNAVAILABLE" };
  }

  const groupSeats = target.pairId ? allSeats.filter((s) => s.pairId === target.pairId) : [target];

  if (target.category === "sweetbox" && groupSeats.length !== 2) {
    return { ok: false, nextSelectedIds: [...currentSelectedIds], reason: "INCOMPLETE_PAIR" };
  }

  const groupIds = groupSeats.map((s) => s.id);
  const currentSet = new Set(currentSelectedIds);
  const anySelected = groupIds.some((id) => currentSet.has(id));

  if (anySelected) {
    const next = currentSelectedIds.filter((id) => !groupIds.includes(id));
    return { ok: true, nextSelectedIds: next };
  }

  // Selecting: every seat in the group must be available
  if (groupSeats.some((s) => s.status !== "available")) {
    return { ok: false, nextSelectedIds: [...currentSelectedIds], reason: "UNAVAILABLE" };
  }

  if (currentSelectedIds.length + groupIds.length > maxSeats) {
    return { ok: false, nextSelectedIds: [...currentSelectedIds], reason: "LIMIT" };
  }

  return {
    ok: true,
    nextSelectedIds: [...currentSelectedIds, ...groupIds],
  };
}

/**
 * Validates that every sweetbox seat in `seatIds` includes its matching partner
 * and total seats do not exceed `maxSeats`.
 */
export function validateSweetboxPairSelection(
  seatIds: readonly string[],
  allSeats: ReadonlyArray<Pick<PairAwareSeat, "id" | "category" | "pairId">>,
  maxSeats: number = MAX_SEATS_PER_BOOKING,
): { valid: boolean; reason?: "LIMIT" | "INCOMPLETE_PAIR"; missingSeatIds?: string[] } {
  if (seatIds.length > maxSeats) {
    return { valid: false, reason: "LIMIT" };
  }

  const selectedSet = new Set(seatIds);
  const missing: string[] = [];

  for (const id of seatIds) {
    const seat = allSeats.find((s) => s.id === id);
    if (!seat?.pairId) continue;
    const partners = allSeats.filter((s) => s.pairId === seat.pairId);
    for (const partner of partners) {
      if (!selectedSet.has(partner.id)) {
        missing.push(partner.id);
      }
    }
  }

  if (missing.length > 0) {
    return {
      valid: false,
      reason: "INCOMPLETE_PAIR",
      missingSeatIds: Array.from(new Set(missing)),
    };
  }

  return { valid: true };
}

export interface CinemaRecommendationResult {
  seatIds: string[];
  seatKeys: string[];
  row: string;
  comfortLabel: ViewingComfortLabel;
  viewingAngleDeg: number;
}

/**
 * Recommends `count` adjacent available seats in the comfortable viewing zone ("Nyaman", 40°–65°)
 * closest to studio center without crossing the center aisle (PRD FR-13).
 * For Sweetbox, recommends complete pairs (2 seats per pair).
 */
export function recommendBestCinemaSeats(
  layout: StudioLayout,
  seats: ReadonlyArray<CinemaShowtimeSeatDto>,
  count: number,
  preferredCategory?: Category | "all",
): CinemaRecommendationResult | null {
  const targetCount = Math.max(1, Math.min(count, MAX_SEATS_PER_BOOKING));
  const seatByKey = new Map<string, CinemaShowtimeSeatDto>();
  for (const s of seats) {
    seatByKey.set(s.seatKey, s);
  }

  let best: { score: number; result: CinemaRecommendationResult } | null = null;

  for (const row of layout.rows) {
    const resolved = row.seats
      .map((ls) => seatByKey.get(ls.id))
      .filter((s): s is CinemaShowtimeSeatDto => Boolean(s));
    if (resolved.length === 0) continue;

    // Split row strictly along the center aisle so recommendations never straddle the walkway
    const leftWing = resolved.filter((s) => s.x < 0);
    const rightWing = resolved.filter((s) => s.x >= 0);

    for (const wing of [leftWing, rightWing]) {
      if (wing.length < targetCount) continue;

      for (let i = 0; i <= wing.length - targetCount; i++) {
        const slice = wing.slice(i, i + targetCount);
        if (slice.some((s) => s.status !== "available")) continue;

        // Keep single category per contiguous recommendation
        const cat = slice[0]!.category;
        if (slice.some((s) => s.category !== cat)) continue;
        if (preferredCategory && preferredCategory !== "all" && cat !== preferredCategory) {
          continue;
        }
        // Skip wheelchair unless explicitly requested
        if (cat === "wheelchair" && preferredCategory !== "wheelchair") continue;

        // Sweetbox must always be complete pairs (AC-07)
        if (cat === "sweetbox") {
          const pairIds = new Set(slice.map((s) => s.pairId).filter(Boolean));
          let pairsComplete = targetCount % 2 === 0 && pairIds.size === targetCount / 2;
          if (pairsComplete) {
            for (const pid of pairIds) {
              const inSlice = slice.filter((s) => s.pairId === pid).length;
              if (inSlice !== 2) {
                pairsComplete = false;
                break;
              }
            }
          }
          if (!pairsComplete) continue;
        }

        const avgX = slice.reduce((sum, s) => sum + s.x, 0) / slice.length;
        const z = layout.firstRowDistance + row.indexFromScreen * layout.rowPitch;
        const dist = Math.hypot(avgX, z);
        const comfort = computeViewingComfort(layout.screen.width, dist);

        // Strong preference for "Nyaman" zone (40°–65°), then centered X and ideal ~52° angle
        const zonePenalty = comfort.label === "Nyaman" ? 0 : 100;
        const anglePenalty = Math.abs(comfort.viewingAngleDeg - 52);
        const centerPenalty = Math.abs(avgX) * 4.5;
        const score = zonePenalty + anglePenalty + centerPenalty;

        if (!best || score < best.score) {
          best = {
            score,
            result: {
              seatIds: slice.map((s) => s.id),
              seatKeys: slice.map((s) => s.seatKey),
              row: row.label,
              comfortLabel: comfort.label,
              viewingAngleDeg: comfort.viewingAngleDeg,
            },
          };
        }
      }
    }
  }

  return best?.result ?? null;
}

/**
 * Detects whether the user's selection leaves a newly stranded single empty seat trapped
 * between occupied/selected seats or an aisle/wall boundary (PRD FR-14, default disabled).
 * Ignores wheelchair rows, sweetbox rows, and pre-existing stranded single gaps.
 */
export function detectStrandedSingleSeat(
  layout: StudioLayout,
  seats: ReadonlyArray<CinemaShowtimeSeatDto>,
  selectedSeatIds: readonly string[],
): string[] {
  if (selectedSeatIds.length === 0) return [];
  const selectedSet = new Set(selectedSeatIds);
  const seatByKey = new Map<string, CinemaShowtimeSeatDto>();
  for (const s of seats) {
    seatByKey.set(s.seatKey, s);
  }

  const strandedKeys: string[] = [];

  for (const row of layout.rows) {
    if (row.isStepFree) continue;
    const resolved = row.seats
      .map((ls) => seatByKey.get(ls.id))
      .filter((s): s is CinemaShowtimeSeatDto => Boolean(s));
    if (resolved.length === 0) continue;
    if (resolved.some((s) => s.category === "sweetbox" || s.category === "wheelchair")) continue;

    const wings = [resolved.filter((s) => s.x < 0), resolved.filter((s) => s.x >= 0)];

    for (const wing of wings) {
      if (wing.length < 3 || !wing.some((s) => selectedSet.has(s.id))) continue;

      for (let i = 0; i < wing.length; i++) {
        const seat = wing[i]!;
        if (seat.status !== "available" || selectedSet.has(seat.id)) continue;

        const left = wing[i - 1];
        const right = wing[i + 1];

        const leftBlockedAfter = !left || left.status !== "available" || selectedSet.has(left.id);
        const rightBlockedAfter =
          !right || right.status !== "available" || selectedSet.has(right.id);

        if (!leftBlockedAfter || !rightBlockedAfter) continue;

        // Only warn if the current selection actually CAUSED the single-seat trap
        const leftBlockedBefore = !left || left.status !== "available";
        const rightBlockedBefore = !right || right.status !== "available";
        const touchesSelection =
          (left ? selectedSet.has(left.id) : false) || (right ? selectedSet.has(right.id) : false);

        if (touchesSelection && !(leftBlockedBefore && rightBlockedBefore)) {
          strandedKeys.push(seat.seatKey);
        }
      }
    }
  }

  return strandedKeys;
}
