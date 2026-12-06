import type { User } from "@prisma/client";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

type AsyncFn = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

export const asyncHandler =
  (fn: AsyncFn): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function pageArgs(q: { page: number; limit: number }): { skip: number; take: number } {
  return { skip: (q.page - 1) * q.limit, take: q.limit };
}

export const idParam = z.object({ id: z.string().min(1).max(64) });

export function currentUser(req: Request): User {
  if (!req.user) throw new HttpError(401, "Authentication required");
  return req.user;
}

export function publicUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    photoUrl: u.photoUrl,
    phone: u.phone,
    role: u.role,
    status: u.status,
    requestedRole: u.requestedRole,
    createdAt: u.createdAt,
  };
}
