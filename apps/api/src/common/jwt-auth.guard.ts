import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import * as jwt from "jsonwebtoken";
import type { Request } from "express";
import { ERROR_CODES, type Role } from "@pulse/shared";
import { getEnv } from "@/infra/env";
import { ApiException } from "./api-exception";
import { AuthenticatedUser, IS_PUBLIC_KEY } from "./auth.decorators";

interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const header = request.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Sesi login diperlukan untuk mengakses fitur ini.",
      );
    }

    const token = header.slice("Bearer ".length).trim();
    try {
      const decoded = jwt.verify(token, getEnv().JWT_ACCESS_SECRET) as AccessTokenPayload;
      request.user = {
        id: decoded.sub,
        email: decoded.email,
        name: decoded.name,
        role: decoded.role,
      };
      return true;
    } catch {
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Token sesi tidak valid atau sudah kedaluwarsa.",
      );
    }
  }
}
