import http from "http";
import { app } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { createSocketServer } from "./sockets";

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Neon can be waking up from idle, so try up to 3 times with backoff. */
async function connectDatabase(): Promise<void> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await prisma.$connect();
      await prisma.$queryRaw`SELECT 1`;
      logger.info("Database connected");
      return;
    } catch (err) {
      logger.warn(`Database connection attempt ${attempt}/3 failed`, err instanceof Error ? err.message : err);
      if (attempt === 3) throw err;
      await sleep(attempt * 3000);
    }
  }
}

async function main(): Promise<void> {
  await connectDatabase();
  const server = http.createServer(app);
  createSocketServer(server);
  server.listen(env.PORT, "0.0.0.0", () => {
    logger.info(`Krishi Connect server listening on 0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = (signal: string): void => {
    logger.info(`${signal} received, shutting down`);
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  logger.error("Failed to start server", err);
  process.exit(1);
});
