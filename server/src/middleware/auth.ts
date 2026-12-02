import type { Request, RequestHandler } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import { firebaseAuth } from "../lib/firebase";
import { asyncHandler, HttpError } from "../lib/http";
import { prisma } from "../lib/prisma";

export async function verifyBearer(req: Request): Promise<DecodedIdToken> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) throw new HttpError(401, "Missing bearer token");
  const token = header.slice(7).trim();
  if (!token) throw new HttpError(401, "Missing bearer token");
  let decoded: DecodedIdToken;
  try {
    decoded = await firebaseAuth.verifyIdToken(token);
  } catch {
    throw new HttpError(401, "Invalid or expired token");
  }
  // Demo accounts own demo rows only and can never authenticate.
  if (decoded.uid.startsWith("demo_")) throw new HttpError(401, "Invalid or expired token");
  return decoded;
}

/** Verifies the Firebase token, then loads the user. Role and status always come from the DB. */
export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const decoded = await verifyBearer(req);
  const user = await prisma.user.findUnique({ where: { firebaseUid: decoded.uid } });
  if (!user) throw new HttpError(401, "Session not initialised. Call POST /api/auth/session first.");
  if (user.firebaseUid.startsWith("demo_")) throw new HttpError(401, "Invalid or expired token");
  if (user.status === "SUSPENDED") throw new HttpError(403, "Account suspended");
  req.user = user;
  req.firebaseToken = decoded;
  next();
});
