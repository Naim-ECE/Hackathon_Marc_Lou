import type { RequestHandler, Response } from "express";
import type { ZodTypeAny } from "zod";

interface Schemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

/** Validates body/query/params with zod; parsed values are read back with valid(). */
export function validate(schemas: Schemas): RequestHandler {
  return (req, res, next) => {
    try {
      const out: Record<string, unknown> = {};
      if (schemas.body) out.body = schemas.body.parse(req.body);
      if (schemas.query) out.query = schemas.query.parse(req.query);
      if (schemas.params) out.params = schemas.params.parse(req.params);
      res.locals.valid = out;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function valid<T extends { body?: unknown; query?: unknown; params?: unknown }>(res: Response): T {
  return res.locals.valid as T;
}
