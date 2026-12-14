import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { map, Observable } from "rxjs";

export interface WrappedResult {
  __wrapped: true;
  data: unknown;
  meta?: Record<string, unknown>;
}

export function withMeta<T>(data: T, meta: Record<string, unknown>): WrappedResult {
  return { __wrapped: true, data, meta };
}

@Injectable()
export class ResponseTransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { requestId?: string }>();
    const response = http.getResponse<Response>();

    const requestId =
      (request.headers["x-request-id"] as string | undefined) ?? `req_${randomUUID().slice(0, 12)}`;
    request.requestId = requestId;
    response.setHeader("x-request-id", requestId);

    return next.handle().pipe(
      map((value) => {
        if (
          value &&
          typeof value === "object" &&
          "__wrapped" in value &&
          (value as WrappedResult).__wrapped === true
        ) {
          const wrapped = value as WrappedResult;
          return {
            data: wrapped.data,
            ...(wrapped.meta ? { meta: wrapped.meta } : {}),
          };
        }
        return { data: value };
      }),
    );
  }
}
