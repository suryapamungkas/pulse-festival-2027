import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { ERROR_CODES, type ErrorCode } from "@pulse/shared";
import { ApiException } from "./api-exception";
import { logger } from "@/infra/logger";

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = request.requestId ?? `req_${randomUUID().slice(0, 12)}`;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = ERROR_CODES.INTERNAL;
    let message = "Terjadi kesalahan internal pada server.";
    let details: Record<string, unknown> | undefined;

    if (exception instanceof ApiException) {
      status = exception.getStatus();
      code = exception.code;
      const body = exception.getResponse() as { message?: string };
      message = body.message ?? message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      message =
        typeof body === "string"
          ? body
          : ((body as { message?: string | string[] }).message?.toString() ?? message);

      if (status === HttpStatus.BAD_REQUEST) code = ERROR_CODES.VALIDATION_FAILED;
      else if (status === HttpStatus.UNAUTHORIZED) code = ERROR_CODES.UNAUTHENTICATED;
      else if (status === HttpStatus.FORBIDDEN) code = ERROR_CODES.FORBIDDEN;
      else if (status === HttpStatus.NOT_FOUND) code = ERROR_CODES.NOT_FOUND;
      else if (status === HttpStatus.CONFLICT) code = ERROR_CODES.SEAT_UNAVAILABLE;
      else if (status === HttpStatus.TOO_MANY_REQUESTS) code = ERROR_CODES.RATE_LIMITED;
    } else {
      logger.error(
        {
          requestId,
          path: request.url,
          method: request.method,
          err: exception instanceof Error ? exception.message : String(exception),
        },
        "Unhandled exception",
      );
    }

    response.setHeader("x-request-id", requestId);
    response.status(status).json({
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        requestId,
      },
    });
  }
}
