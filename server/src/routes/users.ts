import { Router } from "express";
import { z } from "zod";
import { asyncHandler, currentUser, HttpError, publicUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { phoneBd } from "../lib/validators";
import { requireAuth } from "../middleware/auth";
import { validate, valid } from "../middleware/validate";

export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.get("/me", (req, res) => {
  res.json({ data: publicUser(currentUser(req)) });
});

const profileBody = z.object({ name: z.string().trim().min(2).max(80).optional(), phone: phoneBd.optional() });

usersRouter.patch(
  "/me",
  validate({ body: profileBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof profileBody> }>(res);
    const user = await prisma.user.update({ where: { id: currentUser(req).id }, data: body });
    res.json({ data: publicUser(user) });
  }),
);

const roleBody = z.object({ role: z.enum(["AGENT", "VENDOR", "DRIVER"]) });

usersRouter.post(
  "/role-request",
  validate({ body: roleBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof roleBody> }>(res);
    const me = currentUser(req);
    if (me.role !== "BUYER") throw new HttpError(409, "Only buyers can request a role upgrade");
    if (me.status === "PENDING") throw new HttpError(409, "You already have a pending request");
    const user = await prisma.user.update({ where: { id: me.id }, data: { requestedRole: body.role, status: "PENDING" } });
    res.json({ data: publicUser(user) });
  }),
);
