import { HttpStatus, Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import * as jwt from "jsonwebtoken";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Role } from "@prisma/client";
import {
  ERROR_CODES,
  type AuthSessionResponse,
  type LoginInput,
  type RegisterInput,
  type UserProfile,
} from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { getEnv } from "@/infra/env";
import { logger } from "@/infra/logger";
import { PrismaService } from "@/infra/prisma.service";

export const REFRESH_COOKIE_NAME = "pulse_refresh";
export const CSRF_COOKIE_NAME = "pulse_csrf";

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function parseDurationMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl.trim());
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2];
  if (unit === "s") return amount * 1000;
  if (unit === "m") return amount * 60_000;
  if (unit === "h") return amount * 3_600_000;
  return amount * 86_400_000;
}

export interface IssuedTokens {
  session: AuthSessionResponse;
  refreshToken: string;
  csrfToken: string;
  refreshMaxAgeMs: number;
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private toUserProfile(user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    createdAt: Date;
  }): UserProfile {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private signAccessToken(user: { id: string; email: string; name: string; role: Role }): string {
    const env = getEnv();
    return jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      env.JWT_ACCESS_SECRET,
      { expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions["expiresIn"] },
    );
  }

  private async createSessionTokens(
    user: { id: string; name: string; email: string; role: Role; createdAt: Date },
    familyId?: string,
  ): Promise<IssuedTokens> {
    const env = getEnv();
    const rawRefresh = `${randomUUID()}.${randomBytes(32).toString("base64url")}`;
    const csrfToken = randomBytes(24).toString("base64url");
    const refreshMaxAgeMs = parseDurationMs(env.REFRESH_TOKEN_TTL);
    const resolvedFamilyId = familyId ?? randomUUID();

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId: resolvedFamilyId,
        tokenHash: hashToken(rawRefresh),
        expiresAt: new Date(Date.now() + refreshMaxAgeMs),
      },
    });

    const accessToken = this.signAccessToken(user);
    return {
      session: {
        accessToken,
        user: this.toUserProfile(user),
      },
      refreshToken: rawRefresh,
      csrfToken,
      refreshMaxAgeMs,
    };
  }

  async register(input: RegisterInput): Promise<IssuedTokens> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ApiException(
        ERROR_CODES.VALIDATION_FAILED,
        HttpStatus.CONFLICT,
        "Email sudah terdaftar. Silakan masuk atau gunakan email lain.",
      );
    }

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: Role.USER,
      },
    });

    return this.createSessionTokens(user);
  }

  async login(input: LoginInput): Promise<IssuedTokens> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Email atau kata sandi tidak cocok.",
      );
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Email atau kata sandi tidak cocok.",
      );
    }

    return this.createSessionTokens(user);
  }

  async refresh(rawRefreshToken: string | undefined): Promise<IssuedTokens> {
    if (!rawRefreshToken) {
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Refresh token tidak ditemukan.",
      );
    }

    const tokenHash = hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Sesi tidak valid. Silakan masuk kembali.",
      );
    }

    // Reuse detection: revoked token replay invalidates the entire family (AGENTS.md 15)
    if (existing.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      logger.warn(
        { userId: existing.userId, familyId: existing.familyId },
        "Refresh token reuse detected; revoked entire token family",
      );
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Aktivitas sesi mencurigakan terdeteksi. Silakan masuk kembali.",
      );
    }

    if (existing.expiresAt <= new Date()) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Sesi telah berakhir. Silakan masuk kembali.",
      );
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return this.createSessionTokens(existing.user, existing.familyId);
  }

  async logout(rawRefreshToken: string | undefined): Promise<{ loggedOut: boolean }> {
    if (rawRefreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(rawRefreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { loggedOut: true };
  }

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Pengguna tidak ditemukan.",
      );
    }
    return this.toUserProfile(user);
  }
}
