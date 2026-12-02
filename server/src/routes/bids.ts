import { Router } from "express";
import { z } from "zod";
import { asyncHandler, currentUser, HttpError, idParam, pageArgs, pageQuery } from "../lib/http";
import { emitTo } from "../lib/io";
import { prisma } from "../lib/prisma";
import { money } from "../lib/validators";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validate, valid } from "../middleware/validate";

export const bidsRouter = Router();
bidsRouter.use(requireAuth);

const createBody = z.object({
  listingId: z.string().min(1).max(64),
  pricePerKg: money,
  quantityKg: z.number().positive().max(1_000_000),
});

bidsRouter.post(
  "/",
  requireRole("BUYER"),
  validate({ body: createBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof createBody> }>(res);
    const me = currentUser(req);
    const listing = await prisma.listing.findUnique({ where: { id: body.listingId } });
    if (!listing || listing.status !== "OPEN") throw new HttpError(404, "Listing is not open for bids");
    if (listing.isDemo) throw new HttpError(409, "Demo listings cannot receive bids");
    if (listing.agentId === me.id) throw new HttpError(400, "You cannot bid on your own listing");
    if (body.quantityKg > listing.quantityKg) throw new HttpError(400, "Quantity exceeds what is available");
    const bid = await prisma.bid.create({
      data: { listingId: listing.id, buyerId: me.id, pricePerKg: body.pricePerKg, quantityKg: body.quantityKg },
      include: { buyer: { select: { id: true, name: true } } },
    });
    emitTo(`user:${listing.agentId}`, "bid:new", bid);
    res.status(201).json({ data: bid });
  }),
);

bidsRouter.get(
  "/mine",
  requireRole("BUYER"),
  validate({ query: pageQuery }),
  asyncHandler(async (req, res) => {
    const { query } = valid<{ query: z.infer<typeof pageQuery> }>(res);
    const where = { buyerId: currentUser(req).id };
    const [data, total] = await Promise.all([
      prisma.bid.findMany({
        where,
        orderBy: { createdAt: "desc" },
        ...pageArgs(query),
        include: {
          order: { select: { id: true } },
          listing: { select: { id: true, district: true, crop: { select: { nameEn: true, nameBn: true } } } },
        },
      }),
      prisma.bid.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

bidsRouter.get(
  "/incoming",
  requireRole("AGENT"),
  validate({ query: pageQuery }),
  asyncHandler(async (req, res) => {
    const { query } = valid<{ query: z.infer<typeof pageQuery> }>(res);
    const where = { listing: { agentId: currentUser(req).id } };
    const [data, total] = await Promise.all([
      prisma.bid.findMany({
        where,
        orderBy: { createdAt: "desc" },
        ...pageArgs(query),
        include: {
          buyer: { select: { id: true, name: true, phone: true } },
          listing: { select: { id: true, askPricePerKg: true, quantityKg: true, crop: { select: { nameEn: true, nameBn: true } } } },
        },
      }),
      prisma.bid.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

const decideBody = z.object({ status: z.enum(["ACCEPTED", "REJECTED"]) });

bidsRouter.patch(
  "/:id",
  requireRole("AGENT"),
  validate({ params: idParam, body: decideBody }),
  asyncHandler(async (req, res) => {
    const { params, body } = valid<{ params: z.infer<typeof idParam>; body: z.infer<typeof decideBody> }>(res);
    const bid = await prisma.bid.findUnique({ where: { id: params.id }, include: { listing: true } });
    if (!bid || bid.listing.agentId !== currentUser(req).id) throw new HttpError(404, "Bid not found");
    if (bid.status !== "PENDING") throw new HttpError(409, "This bid was already decided");

    const updated = await prisma.$transaction(async (tx) => {
      if (body.status === "ACCEPTED") {
        // Only one accepted bid per listing: atomically claim the OPEN listing.
        const claim = await tx.listing.updateMany({ where: { id: bid.listingId, status: "OPEN" }, data: { status: "RESERVED" } });
        if (claim.count !== 1) throw new HttpError(409, "Listing is no longer open");
      }
      return tx.bid.update({ where: { id: bid.id }, data: { status: body.status } });
    });
    emitTo([`user:${bid.buyerId}`, `user:${bid.listing.agentId}`], "bid:updated", updated);
    res.json({ data: updated });
  }),
);
