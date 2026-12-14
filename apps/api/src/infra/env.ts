import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_URL: z.string().url(),
  API_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL: z.string().default("30d"),
  HOLD_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  MAX_SEATS_PER_BOOKING: z.coerce.number().int().positive().default(6),
  MIDTRANS_SERVER_KEY: z.string().min(1),
  MIDTRANS_CLIENT_KEY: z.string().min(1),
  MIDTRANS_IS_PRODUCTION: z
    .string()
    .transform((v) => v === "true")
    .default("false"),
  QR_SIGNING_SECRET: z.string().min(16),
  QR_SIGNING_SECRET_PREVIOUS: z.string().optional(),
  CORS_ORIGINS: z.string().optional(),
  COOKIE_SAME_SITE: z.enum(["lax", "none"]).optional(),
  DISABLE_RATE_LIMIT: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

export function resolveAllowedOrigins(
  env: Pick<AppEnv, "APP_URL" | "CORS_ORIGINS" | "NODE_ENV">,
): string[] {
  const origins = new Set<string>([normalizeOrigin(env.APP_URL)]);
  if (env.CORS_ORIGINS) {
    for (const raw of env.CORS_ORIGINS.split(",")) {
      const cleaned = normalizeOrigin(raw);
      if (cleaned) origins.add(cleaned);
    }
  }
  if (env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return Array.from(origins);
}

export function resolveCookieSameSite(
  env: Pick<AppEnv, "NODE_ENV" | "APP_URL" | "API_URL" | "COOKIE_SAME_SITE">,
): "lax" | "none" {
  if (env.COOKIE_SAME_SITE) {
    return env.COOKIE_SAME_SITE;
  }
  if (env.NODE_ENV !== "production") {
    return "lax";
  }
  try {
    return new URL(env.APP_URL).hostname !== new URL(env.API_URL).hostname ? "none" : "lax";
  } catch {
    return "lax";
  }
}

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${missing}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
