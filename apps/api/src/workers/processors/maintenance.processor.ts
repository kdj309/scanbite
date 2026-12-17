import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import { type OnApplicationBootstrap } from "@nestjs/common";
import { Job, Queue } from "bullmq";
import { JOB_SWEEP_STUCK, QUEUE_MAINTENANCE } from "../queue-names";
import { StuckSubmissionSweeper } from "../stuck-submissions";

const SWEEP_EVERY_MS = 10 * 60 * 1000;

/** Housekeeping on a schedule; runs in the worker process only. */
@Processor(QUEUE_MAINTENANCE)
export class MaintenanceProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  constructor(
    @InjectQueue(QUEUE_MAINTENANCE) private readonly queue: Queue,
    private readonly sweeper: StuckSubmissionSweeper
  ) {
    super();
  }

  /** Idempotent: re-running on every boot keeps a single schedule. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      JOB_SWEEP_STUCK,
      { every: SWEEP_EVERY_MS },
      { name: JOB_SWEEP_STUCK }
    );
  }

  async process(job: Job): Promise<void> {
    if (job.name === JOB_SWEEP_STUCK) {
      await this.sweeper.sweep();
    }
  }
}
