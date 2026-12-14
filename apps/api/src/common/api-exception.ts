import { HttpException, HttpStatus } from "@nestjs/common";
import type { ErrorCode } from "@pulse/shared";

export class ApiException extends HttpException {
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    status: HttpStatus,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super({ code, message, details }, status);
    this.code = code;
    this.details = details;
  }
}
