import { Prisma, PrismaClient } from "@prisma/client";
import { logger } from "./logger";

const base = new PrismaClient();

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// Neon (and any serverless Postgres) drops idle connections and takes a few seconds to wake up.
const UNREACHABLE = new Set(["P1001", "P1002"]); // server not reachable: the query never ran, safe to retry anything
const DROPPED = new Set(["P1008", "P1017", "P2024"]); // timeout / closed connection / pool timeout: retry reads only
const READ_OPERATIONS = new Set(["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy", "$queryRaw"]);

function errorCode(err: unknown): string | undefined {
  if (err instanceof Prisma.PrismaClientKnownRequestError) return err.code;
  if (err instanceof Prisma.PrismaClientInitializationError) return err.errorCode ?? "P1001";
  return undefined;
}

/** Prisma client that transparently retries transient connection errors with backoff. */
export const prisma = base.$extends({
  query: {
    async $allOperations({ operation, args, query }) {
      const delays = [400, 1200, 3000];
      for (let attempt = 0; ; attempt++) {
        try {
          return await query(args);
        } catch (err) {
          const code = errorCode(err);
          const retryable = code !== undefined && (UNREACHABLE.has(code) || (DROPPED.has(code) && READ_OPERATIONS.has(operation)));
          if (!retryable || attempt >= delays.length) throw err;
          logger.warn(`Database ${code} on ${operation}, retry ${attempt + 1}/${delays.length}`);
          await sleep(delays[attempt]);
        }
      }
    },
  },
});
