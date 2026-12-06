import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler, currentUser, HttpError, idParam, pageArgs, pageQuery, publicUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validate, valid } from "../middleware/validate";
import { assignDriver, orderInclude } from "../services/order.service";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

const usersQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(),
  role: z.enum(["BUYER", "AGENT", "VENDOR", "DRIVER", "ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "PENDING", "SUSPENDED"]).optional(),
});

adminRouter.get(
  "/users",
  validate({ query: usersQuery }),
  asyncHandler(async (_req, res) => {
    const { query } = valid<{ query: z.infer<typeof usersQuery> }>(res);
    const where: Prisma.UserWhereInput = {
      firebaseUid: { not: { startsWith: "demo_" } },
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { OR: [{ name: { contains: query.q, mode: "insensitive" } }, { email: { contains: query.q, mode: "insensitive" } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.user.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query) }),
      prisma.user.count({ where }),
    ]);
    res.json({ data: rows.map(publicUser), page: query.page, limit: query.limit, total });
  }),
);

const userAction = z.object({ action: z.enum(["approve", "reject", "suspend", "activate"]) });

adminRouter.patch(
  "/users/:id",
  validate({ params: idParam, body: userAction }),
  asyncHandler(async (req, res) => {
    const { params, body } = valid<{ params: z.infer<typeof idParam>; body: z.infer<typeof userAction> }>(res);
    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target || target.firebaseUid.startsWith("demo_")) throw new HttpError(404, "User not found");
    if (target.id === currentUser(req).id) throw new HttpError(400, "You cannot change your own account");
    if (target.role === "ADMIN") throw new HttpError(403, "Admin accounts cannot be modified here");

    let data: Prisma.UserUpdateInput;
    switch (body.action) {
      case "approve":
        if (!target.requestedRole) throw new HttpError(409, "No pending role request");
        data = { role: target.requestedRole, requestedRole: null, status: "ACTIVE" };
        break;
      case "reject":
        data = { requestedRole: null, status: "ACTIVE" };
        break;
      case "suspend":
        data = { status: "SUSPENDED" };
        break;
      default:
        data = { status: target.requestedRole ? "PENDING" : "ACTIVE" };
    }
    const user = await prisma.user.update({ where: { id: target.id }, data });
    res.json({ data: publicUser(user) });
  }),
);

const ordersQuery = pageQuery.extend({
  status: z.enum(["CREATED", "PAYMENT_PENDING", "PAID", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "CANCELLED"]).optional(),
});

adminRouter.get(
  "/orders",
  validate({ query: ordersQuery }),
  asyncHandler(async (_req, res) => {
    const { query } = valid<{ query: z.infer<typeof ordersQuery> }>(res);
    const where: Prisma.OrderWhereInput = query.status ? { status: query.status } : {};
    const [data, total] = await Promise.all([
      prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query), include: orderInclude }),
      prisma.order.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

const driverBody = z.object({ driverId: z.string().min(1).max(64) });

adminRouter.patch(
  "/orders/:id/driver",
  validate({ params: idParam, body: driverBody }),
  asyncHandler(async (_req, res) => {
    const { params, body } = valid<{ params: z.infer<typeof idParam>; body: z.infer<typeof driverBody> }>(res);
    res.json({ data: await assignDriver(params.id, body.driverId) });
  }),
);

adminRouter.get(
  "/stats",
  asyncHandler(async (_req, res) => {
    const realUsers: Prisma.UserWhereInput = { firebaseUid: { not: { startsWith: "demo_" } } };
    const [usersByRole, pendingRequests, ordersByStatus, revenue, products, openListings] = await Promise.all([
      prisma.user.groupBy({ by: ["role"], where: realUsers, _count: { _all: true } }),
      prisma.user.count({ where: { ...realUsers, status: "PENDING" } }),
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.order.aggregate({
        where: { status: { in: ["PAID", "PICKED_UP", "IN_TRANSIT", "DELIVERED"] } },
        _sum: { totalAmount: true, commissionAmount: true },
      }),
      prisma.product.count({ where: { isDemo: false } }),
      prisma.listing.count({ where: { status: "OPEN", isDemo: false } }),
    ]);
    res.json({
      data: {
        usersByRole: Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all])),
        pendingRequests,
        ordersByStatus: Object.fromEntries(ordersByStatus.map((r) => [r.status, r._count._all])),
        gmv: revenue._sum.totalAmount ?? 0,
        commission: revenue._sum.commissionAmount ?? 0,
        products,
        openListings,
      },
    });
  }),
);
