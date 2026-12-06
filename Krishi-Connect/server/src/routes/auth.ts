import { Prisma } from "@prisma/client";
import { Router } from "express";
import { env } from "../config/env";
import { asyncHandler, HttpError, publicUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { verifyBearer } from "../middleware/auth";
import { authLimiter } from "../middleware/rateLimit";

export const authRouter = Router();

authRouter.post(
  "/session",
  authLimiter,
  asyncHandler(async (req, res) => {
    const decoded = await verifyBearer(req);
    const email = decoded.email?.toLowerCase();
    if (!email) throw new HttpError(400, "Your Google account has no email");
    if (decoded.email_verified === false) throw new HttpError(403, "Email is not verified");

    let user;
    try {
      user = await prisma.user.upsert({
        where: { firebaseUid: decoded.uid },
        update: {},
        create: {
          firebaseUid: decoded.uid,
          email,
          name: decoded.name ?? email.split("@")[0],
          photoUrl: decoded.picture ?? null,
          // ADMIN only by matching ADMIN_EMAILS at first login.
          role: env.adminEmails.has(email) ? "ADMIN" : "BUYER",
          status: "ACTIVE",
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new HttpError(409, "An account with this email already exists");
      }
      throw err;
    }
    if (user.status === "SUSPENDED") throw new HttpError(403, "Account suspended");
    res.json({ data: publicUser(user) });
  }),
);
