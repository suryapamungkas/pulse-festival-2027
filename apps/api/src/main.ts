import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { API_PREFIX } from "@pulse/shared";
import { AppModule } from "./app.module";
import { getEnv, resolveAllowedOrigins } from "./infra/env";
import { logger } from "./infra/logger";

async function bootstrap() {
  // Validate all required env variables strictly on boot (AGENTS.md 17)
  const env = getEnv();

  const app = await NestFactory.create(AppModule, {
    logger: ["error", "warn"],
  });

  // Trust HTTPS reverse proxy headers on Railway / Render / Fly.io
  const httpServer = app.getHttpAdapter().getInstance() as {
    set?: (setting: string, val: unknown) => void;
  };
  httpServer.set?.("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(cookieParser());

  const allowedOrigins = resolveAllowedOrigins(env);
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      const normalized = origin?.replace(/\/+$/, "");
      if (!normalized || allowedOrigins.includes(normalized)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Idempotency-Key",
      "X-CSRF-Token",
      "X-Request-Id",
    ],
  });

  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ""));

  await app.listen(env.PORT, "0.0.0.0");
  logger.info(
    { port: env.PORT, prefix: API_PREFIX, allowedOrigins },
    "PULSE Festival API listening",
  );
}

void bootstrap();
