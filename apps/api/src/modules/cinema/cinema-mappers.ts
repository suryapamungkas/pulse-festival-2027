import {
  AgeRating as PrismaAgeRating,
  CinemaSeatCategory as PrismaCinemaSeatCategory,
  City as PrismaCity,
  DayType as PrismaDayType,
  SeatStatus,
  StudioType as PrismaStudioType,
} from "@prisma/client";
import type {
  AgeRating,
  Category,
  CinemaPricingRuleDto,
  CinemaSeatStatus,
  City,
  DayType,
  StudioType,
} from "@pulse/shared";

export function mapPrismaCity(city: PrismaCity): City {
  return city === PrismaCity.JAKARTA ? "jakarta" : "surabaya";
}

export function mapCityToPrisma(city: City): PrismaCity {
  return city === "jakarta" ? PrismaCity.JAKARTA : PrismaCity.SURABAYA;
}

export function mapPrismaStudioType(type: PrismaStudioType): StudioType {
  return type === PrismaStudioType.PREMIERE ? "premiere" : "regular";
}

export function mapPrismaCategory(category: PrismaCinemaSeatCategory | null): Category {
  switch (category) {
    case PrismaCinemaSeatCategory.SWEETBOX:
      return "sweetbox";
    case PrismaCinemaSeatCategory.PREMIERE:
      return "premiere";
    case PrismaCinemaSeatCategory.WHEELCHAIR:
      return "wheelchair";
    default:
      return "regular";
  }
}

export function mapPrismaAgeRating(rating: PrismaAgeRating): AgeRating {
  switch (rating) {
    case PrismaAgeRating.SU:
      return "SU";
    case PrismaAgeRating.R13:
      return "13+";
    case PrismaAgeRating.D17:
      return "17+";
    case PrismaAgeRating.D21:
      return "21+";
  }
}

export function mapPrismaDayType(dayType: PrismaDayType): DayType {
  switch (dayType) {
    case PrismaDayType.FRI:
      return "fri";
    case PrismaDayType.WEEKEND_HOLIDAY:
      return "weekend_holiday";
    default:
      return "mon_thu";
  }
}

export function mapCinemaSeatDisplayStatus(
  dbStatus: SeatStatus,
  isHeld: boolean,
): CinemaSeatStatus {
  if (dbStatus === SeatStatus.SOLD) return "sold";
  if (dbStatus === SeatStatus.BLOCKED) return "disabled";
  if (isHeld) return "locked";
  return "available";
}

export function mapPrismaPricingRules(
  rows: ReadonlyArray<{
    city: PrismaCity;
    category: PrismaCinemaSeatCategory;
    dayType: PrismaDayType;
    price: number;
  }>,
): CinemaPricingRuleDto[] {
  return rows.map((r) => ({
    city: mapPrismaCity(r.city),
    category: mapPrismaCategory(r.category),
    dayType: mapPrismaDayType(r.dayType),
    price: r.price,
  }));
}
