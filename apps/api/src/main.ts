import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { API_VERSION_PREFIX } from "@foodscanner/shared";
import { AppModule } from "./app.module";
import type { Env } from "./config/env";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // On SIGTERM (every deploy) run onModuleDestroy: close Redis and let
  // in-flight requests finish instead of being cut.
  app.enableShutdownHooks();
  const config = app.get(ConfigService<Env, true>);
  const port = config.get("PORT", { infer: true });
  const trustProxy = config.get("TRUST_PROXY", { infer: true });
  if (trustProxy) {
    app.set("trust proxy", trustProxy);
  }

  app.setGlobalPrefix(API_VERSION_PREFIX.replace(/^\//, ""), {
    exclude: ["health"],
  });

  await app.listen(port);
  Logger.log(`API listening on http://127.0.0.1:${port}`);
}

void bootstrap();
