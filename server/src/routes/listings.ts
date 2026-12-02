import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler, currentUser, HttpError, idParam, pageArgs, pageQuery } from "../lib/http";
import { emitTo } from "../lib/io";
import { prisma } from "../lib/prisma";
import { cloudinaryImageUrl, money, phoneBd } from "../lib/validators";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validate, valid } from "../middleware/validate";
import { findDistrictById } from "../services/geo.service";

export const listingsRouter = Router();

// farmerPhone is private: only the owning agent ever sees it.
const publicSelect = {
  id: true,
  farmerName: true,
  cropId: true,
  quantityKg: true,
  askPricePerKg: true,
  district: true,
  districtId: true,
  lat: true,
  lng: true,
  imageUrls: true,
  status: true,
  isDemo: true,
  createdAt: true,
  agentId: true,
  crop: { select: { slug: true, nameEn: true, nameBn: true } },
  agent: { select: { id: true, name: true } },
} satisfies Prisma.ListingSelect;

const listQuery = pageQuery.extend({
  cropId: z.string().max(64).optional(),
  district: z.string().max(60).optional(),
  districtId: z.coerce.number().int().optional(),
  status: z.enum(["OPEN", "RESERVED", "SOLD", "CANCELLED"]).default("OPEN"),
});

listingsRouter.get(
  "/",
  validate({ query: listQuery }),
  asyncHandler(async (_req, res) => {
    const { query } = valid<{ query: z.infer<typeof listQuery> }>(res);
    const where: Prisma.ListingWhereInput = {
      status: query.status,
      ...(query.cropId ? { cropId: query.cropId } : {}),
      ...(query.district ? { district: query.district } : {}),
      ...(query.districtId ? { districtId: query.districtId } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.listing.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query), select: publicSelect }),
      prisma.listing.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

listingsRouter.get(
  "/mine",
  requireAuth,
  requireRole("AGENT"),
  validate({ query: pageQuery }),
  asyncHandler(async (req, res) => {
    const { query } = valid<{ query: z.infer<typeof pageQuery> }>(res);
    const where = { agentId: currentUser(req).id };
    const [data, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        orderBy: { createdAt: "desc" },
        ...pageArgs(query),
        include: { crop: { select: { slug: true, nameEn: true, nameBn: true } }, _count: { select: { bids: true } } },
      }),
      prisma.listing.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

listingsRouter.get(
  "/:id",
  validate({ params: idParam }),
  asyncHandler(async (_req, res) => {
    const { params } = valid<{ params: z.infer<typeof idParam> }>(res);
    const data = await prisma.listing.findUnique({ where: { id: params.id }, select: publicSelect });
    if (!data) throw new HttpError(404, "Listing not found");
    res.json({ data });
  }),
);

listingsRouter.get(
  "/:id/bids",
  requireAuth,
  requireRole("AGENT"),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { params } = valid<{ params: z.infer<typeof idParam> }>(res);
    const listing = await prisma.listing.findUnique({ where: { id: params.id } });
    if (!listing || listing.agentId !== currentUser(req).id) throw new HttpError(404, "Listing not found");
    const data = await prisma.bid.findMany({
      where: { listingId: listing.id },
      orderBy: { createdAt: "desc" },
      include: { buyer: { select: { id: true, name: true, phone: true } } },
    });
    res.json({ data });
  }),
);

const createBody = z.object({
  farmerName: z.string().trim().min(2).max(80),
  farmerPhone: phoneBd,
  cropId: z.string().min(1).max(64),
  quantityKg: z.number().positive().max(1_000_000),
  askPricePerKg: money,
  districtId: z.number().int(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  imageUrls: z.array(cloudinaryImageUrl).max(5).default([]),
});

listingsRouter.post(
  "/",
  requireAuth,
  requireRole("AGENT"),
  validate({ body: createBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof createBody> }>(res);
    const district = findDistrictById(body.districtId);
    if (!district) throw new HttpError(400, "Unknown district");
    const crop = await prisma.crop.findUnique({ where: { id: body.cropId } });
    if (!crop) throw new HttpError(404, "Unknown crop");
    const listing = await prisma.listing.create({
      data: {
        agentId: currentUser(req).id,
        farmerName: body.farmerName,
        farmerPhone: body.farmerPhone,
        cropId: crop.id,
        quantityKg: body.quantityKg,
        askPricePerKg: body.askPricePerKg,
        district: district.name,
        districtId: district.id,
        lat: body.lat ?? district.lat,
        lng: body.lng ?? district.lng,
        imageUrls: body.imageUrls,
        status: "OPEN",
        isDemo: false,
      },
      select: publicSelect,
    });
    emitTo("role:BUYER", "listing:new", listing);
    res.status(201).json({ data: listing });
  }),
);

const patchBody = z.object({
  quantityKg: z.number().positive().max(1_000_000).optional(),
  askPricePerKg: money.optional(),
  status: z.enum(["OPEN", "CANCELLED"]).optional(),
  imageUrls: z.array(cloudinaryImageUrl).max(5).optional(),
});

listingsRouter.patch(
  "/:id",
  requireAuth,
  requireRole("AGENT"),
  validate({ params: idParam, body: patchBody }),
  asyncHandler(async (req, res) => {
    const { params, body } = valid<{ params: z.infer<typeof idParam>; body: z.infer<typeof patchBody> }>(res);
    const existing = await prisma.listing.findUnique({ where: { id: params.id } });
    if (!existing || existing.agentId !== currentUser(req).id) throw new HttpError(404, "Listing not found");
    if (existing.status === "SOLD") throw new HttpError(409, "A sold listing cannot be changed");
    if (existing.status === "RESERVED" && (body.askPricePerKg !== undefined || body.quantityKg !== undefined)) {
      throw new HttpError(409, "A reserved listing's price and quantity are locked");
    }
    const data = await prisma.listing.update({ where: { id: existing.id }, data: body, select: publicSelect });
    res.json({ data });
  }),
);
