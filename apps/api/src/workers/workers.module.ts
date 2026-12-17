import { BullModule } from "@nestjs/bullmq";
import { Global, Module, type Provider } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ConsensusModule } from "../consensus/consensus.module";
import { DevicesModule } from "../devices/devices.module";
import { PersonalizationModule } from "../personalization/personalization.module";
import { ExpoPushSender } from "../push/expo-push-sender";
import { NoopPushSender } from "../push/noop-push-sender";
import { PushNotifier } from "../push/push-notifier";
import { PushSender } from "../push/push-sender";
import type { Env } from "../config/env";
import { ProductVersionIngestionModule } from "../product-versions/product-version-ingestion.module";
import { ScansModule } from "../scans/scans.module";
import { ScoringModule } from "../scoring/scoring.module";
import { ExtractionPipeline } from "./extraction.pipeline";
import { JobQueuesService } from "./job-queues.service";
import { KEEP_DEAD_LETTERS, KEEP_FINISHED_JOBS } from "./job-retention";
import { DlqProcessor } from "./processors/dlq.processor";
import { MaintenanceProcessor } from "./processors/maintenance.processor";
import { ExtractionProcessor } from "./processors/extraction.processor";
import { NotificationProcessor } from "./processors/notification.processor";
import { PromoteProcessor } from "./processors/promote.processor";
import {
  QUEUE_DLQ,
  QUEUE_EXTRACTION,
  QUEUE_MAINTENANCE,
  QUEUE_NOTIFICATION,
  QUEUE_PROMOTE,
} from "./queue-names";
import { StuckSubmissionSweeper } from "./stuck-submissions";
import { bullmqConnection } from "./redis-connection";
import { SeedService } from "./seed/seed.service";
import { ClaudeVisionAdapter } from "./vision/claude-vision.adapter";
import { GeminiVisionAdapter } from "./vision/gemini-vision.adapter";
import { StubVisionAdapter } from "./vision/stub-vision.adapter";
import { TieredVisionAdapter } from "./vision/tiered-vision.adapter";
import { VISION_PORT, type VisionPort } from "./vision/vision.port";

function workerModeEnabled(): boolean {
  const raw = process.env.WORKER_MODE;
  return raw === "true" || raw === "1";
}

const processors: Provider[] = workerModeEnabled()
  ? [
      ExtractionProcessor,
      NotificationProcessor,
      PromoteProcessor,
      DlqProcessor,
      MaintenanceProcessor,
    ]
  : [];

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        connection: bullmqConnection(config.get("REDIS_URL", { infer: true })),
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUE_EXTRACTION, defaultJobOptions: KEEP_FINISHED_JOBS },
      { name: QUEUE_NOTIFICATION, defaultJobOptions: KEEP_FINISHED_JOBS },
      { name: QUEUE_PROMOTE, defaultJobOptions: KEEP_FINISHED_JOBS },
      { name: QUEUE_DLQ, defaultJobOptions: KEEP_DEAD_LETTERS },
      { name: QUEUE_MAINTENANCE, defaultJobOptions: KEEP_FINISHED_JOBS }
    ),
    ScoringModule,
    ConsensusModule,
    ProductVersionIngestionModule,
    PersonalizationModule,
    DevicesModule,
    ScansModule,
  ],
  providers: [
    JobQueuesService,
    StuckSubmissionSweeper,
    StubVisionAdapter,
    GeminiVisionAdapter,
    ClaudeVisionAdapter,
    TieredVisionAdapter,
    {
      provide: VISION_PORT,
      useFactory: (
        config: ConfigService<Env, true>,
        stub: StubVisionAdapter,
        tiered: TieredVisionAdapter
      ): VisionPort =>
        config.get("VISION_PROVIDER", { infer: true }) === "tiered"
          ? tiered
          : stub,
      inject: [ConfigService, StubVisionAdapter, TieredVisionAdapter],
    },
    SeedService,
    ExtractionPipeline,
    ExpoPushSender,
    NoopPushSender,
    {
      provide: PushSender,
      useFactory: (
        config: ConfigService<Env, true>,
        expo: ExpoPushSender,
        noop: NoopPushSender
      ): PushSender =>
        config.get("PUSH_PROVIDER", { infer: true }) === "expo" ? expo : noop,
      inject: [ConfigService, ExpoPushSender, NoopPushSender],
    },
    PushNotifier,
    ...processors,
  ],
  exports: [JobQueuesService],
})
export class WorkersModule {}
