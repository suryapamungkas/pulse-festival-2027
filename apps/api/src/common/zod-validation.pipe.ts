import { HttpStatus, PipeTransform } from "@nestjs/common";
import type { ZodSchema } from "zod";
import { ERROR_CODES } from "@pulse/shared";
import { ApiException } from "./api-exception";

export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      }));
      const isSeatLimit = parsed.error.issues.some(
        (i) => i.path.includes("seatIds") && i.code === "too_big",
      );
      throw new ApiException(
        isSeatLimit ? ERROR_CODES.BOOKING_LIMIT_EXCEEDED : ERROR_CODES.VALIDATION_FAILED,
        isSeatLimit ? HttpStatus.UNPROCESSABLE_ENTITY : HttpStatus.BAD_REQUEST,
        issues[0]?.message ?? "Input tidak valid.",
        { issues },
      );
    }
    return parsed.data;
  }
}
