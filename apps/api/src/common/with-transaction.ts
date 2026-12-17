import type { ClientSession, Connection } from "mongoose";

/**
 * Dev/single-node Mongo has no replica set, so multi-document transactions
 * aren't available. Outside production this falls back to running the same
 * operation without a session rather than hard-failing locally. In
 * production a missing replica set is a misconfiguration and must fail
 * loudly, never silently run without a transaction.
 */
function isTransactionUnsupported(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("Transaction numbers are only allowed") ||
    message.includes("replica set")
  );
}

/**
 * Runs `fn` in a transaction. Mongoose's connection.transaction() retries
 * the whole callback on TransientTransactionError (write conflicts, Atlas
 * failovers) and the commit on UnknownTransactionCommitResult, and resets
 * the state of documents saved inside it between attempts. `fn` may run
 * more than once, so it must only write through the session.
 */
export async function withTransactionFallback<T>(
  connection: Connection,
  fn: (session?: ClientSession) => Promise<T>
): Promise<T> {
  try {
    return await connection.transaction((session) => fn(session));
  } catch (error) {
    if (
      process.env.NODE_ENV !== "production" &&
      isTransactionUnsupported(error)
    ) {
      return fn(undefined);
    }
    throw error;
  }
}
