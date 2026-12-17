process.env.WORKER_MODE = "true";

async function bootstrap() {
  const { Logger } = await import("@nestjs/common");
  const { NestFactory } = await import("@nestjs/core");
  const { AppModule } = await import("./app.module");
  const app = await NestFactory.createApplicationContext(AppModule);
  // On SIGTERM (every deploy) close the BullMQ workers, which waits for the
  // job in progress to finish, instead of abandoning it to be re-run (and
  // the vision read paid for again). docker-compose gives it 60 s.
  app.enableShutdownHooks();
  Logger.log(
    "Worker process started (extraction, notification, promote, DLQ, maintenance)"
  );
}

void bootstrap();
