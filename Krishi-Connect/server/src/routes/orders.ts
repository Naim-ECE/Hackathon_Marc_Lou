import { OrderStatus, type Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler, currentUser, HttpError, idParam, pageArgs, pageQuery } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validate, valid } from "../middleware/validate";
import { createOrder, driverUpdateStatus, isParticipant, orderInclude, orderInputSchema } from "../services/order.service";

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

ordersRouter.post(
  "/",
  requireRole("BUYER"),
  validate({ body: orderInputSchema }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof orderInputSchema> }>(res);
    const order = await createOrder(currentUser(req), body);
    res.status(201).json({ data: order });
  }),
);

// Orders where I am the buyer or the seller (vendor/agent dashboards use this too).
ordersRouter.get(
  "/mine",
  validate({ query: pageQuery }),
  asyncHandler(async (req, res) => {
    const { query } = valid<{ query: z.infer<typeof pageQuery> }>(res);
    const me = currentUser(req);
    const where: Prisma.OrderWhereInput = { OR: [{ buyerId: me.id }, { sellerId: me.id }] };
    const [data, total] = await Promise.all([
      prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query), include: orderInclude }),
      prisma.order.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

ordersRouter.get(
  "/assigned",
  requireRole("DRIVER"),
  validate({ query: pageQuery }),
  asyncHandler(async (req, res) => {
    const { query } = valid<{ query: z.infer<typeof pageQuery> }>(res);
    const where = { driverId: currentUser(req).id };
    const [data, total] = await Promise.all([
      prisma.order.findMany({ where, orderBy: { updatedAt: "desc" }, ...pageArgs(query), include: orderInclude }),
      prisma.order.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

ordersRouter.get(
  "/:id",
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { params } = valid<{ params: z.infer<typeof idParam> }>(res);
    const order = await prisma.order.findUnique({ where: { id: params.id }, include: orderInclude });
    if (!order || !isParticipant(currentUser(req), order)) throw new HttpError(404, "Order not found");
    res.json({ data: order });
  }),
);

const statusBody = z.object({ status: z.nativeEnum(OrderStatus) });

ordersRouter.patch(
  "/:id/status",
  requireRole("DRIVER"),
  validate({ params: idParam, body: statusBody }),
  asyncHandler(async (req, res) => {
    const { params, body } = valid<{ params: z.infer<typeof idParam>; body: z.infer<typeof statusBody> }>(res);
    const order = await driverUpdateStatus(currentUser(req), params.id, body.status);
    res.json({ data: order });
  }),
);
