import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { API_PREFIX } from "@pulse/shared";
import { AppModule } from "./app.module";
import { getEnv } from "./infra/env";
import { logger } from "./infra/logger";

async function bootstrap() {
  // Validate all required env variables strictly on boot (AGENTS.md 17)
  const env = getEnv();

  const app = await NestFactory.create(AppModule, {
    logger: ["error", "warn"],
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(cookieParser());

  const allowedOrigins = [env.APP_URL, "http://127.0.0.1:3000"];
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || allowedOrigins.includes(origin)) {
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

  await app.listen(env.PORT);
  logger.info({ port: env.PORT, prefix: API_PREFIX }, "PULSE Festival API listening");
}

void bootstrap();
