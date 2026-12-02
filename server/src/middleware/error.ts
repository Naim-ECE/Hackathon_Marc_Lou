import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { HttpError } from "../lib/http";
import { logger } from "../lib/logger";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { message: "Not found" } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: { message: "Validation failed", details: err.flatten() } });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { message: err.message, code: err.code } });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({ error: { message: "Already exists" } });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({ error: { message: "Not found" } });
      return;
    }
  }
  const type = (err as { type?: string }).type;
  if (type === "entity.parse.failed") {
    res.status(400).json({ error: { message: "Invalid JSON" } });
    return;
  }
  if (type === "entity.too.large") {
    res.status(413).json({ error: { message: "Request body too large" } });
    return;
  }
  logger.error("Unhandled error", err);
  res.status(500).json({
    error: { message: env.isProd ? "Internal server error" : err instanceof Error ? err.message : "Internal server error" },
  });
};
