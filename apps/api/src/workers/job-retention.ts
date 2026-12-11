import type { DefaultJobOptions } from "bullmq";

const DAY_SECONDS = 24 * 60 * 60;

/**
 * BullMQ keeps every finished job in Redis unless told otherwise, so the
 * queues would grow forever. Keep a day of completed jobs and a week of
 * failed ones (enough to look into a failure), each capped by count.
 */
export const KEEP_FINISHED_JOBS: DefaultJobOptions = {
  removeOnComplete: { age: DAY_SECONDS, count: 1000 },
  removeOnFail: { age: 7 * DAY_SECONDS, count: 1000 },
};

/** Dead letters are the record of what gave up: kept for 30 days. */
export const KEEP_DEAD_LETTERS: DefaultJobOptions = {
  removeOnComplete: { age: 30 * DAY_SECONDS, count: 5000 },
  removeOnFail: { age: 30 * DAY_SECONDS, count: 5000 },
};
