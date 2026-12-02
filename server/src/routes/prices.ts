import { Router } from "express";
import { z } from "zod";
import { broadcast } from "../lib/io";
import { asyncHandler, currentUser, HttpError, pageArgs, pageQuery } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validate, valid } from "../middleware/validate";
import { buildForecast } from "../services/forecast.service";
import { findDistrictById } from "../services/geo.service";

export const cropsRouter = Router();
cropsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const data = await prisma.crop.findMany({ orderBy: { nameEn: "asc" } });
    res.json({ data });
  }),
);

export const pricesRouter = Router();

const listQuery = pageQuery.extend({
  cropId: z.string().min(1).max(64).optional(),
  district: z.string().min(1).max(60).optional(),
});

pricesRouter.get(
  "/",
  validate({ query: listQuery }),
  asyncHandler(async (_req, res) => {
    const { query } = valid<{ query: z.infer<typeof listQuery> }>(res);
    const where = { ...(query.cropId ? { cropId: query.cropId } : {}), ...(query.district ? { district: query.district } : {}) };
    const [rows, total] = await Promise.all([
      prisma.marketPrice.findMany({
        where,
        orderBy: { recordedAt: "desc" },
        ...pageArgs(query),
        select: {
          id: true,
          cropId: true,
          district: true,
          districtId: true,
          pricePerKg: true,
          source: true,
          isDemo: true,
          recordedAt: true,
          crop: { select: { slug: true, nameEn: true, nameBn: true } },
        },
      }),
      prisma.marketPrice.count({ where }),
    ]);
    res.json({ data: rows, page: query.page, limit: query.limit, total, hasDemo: rows.some((r) => r.isDemo) });
  }),
);

const forecastQuery = z.object({
  cropId: z.string().min(1).max(64),
  district: z.string().min(1).max(60),
  days: z.coerce.number().int().min(1).max(14).default(7),
});

pricesRouter.get(
  "/forecast",
  validate({ query: forecastQuery }),
  asyncHandler(async (_req, res) => {
    const { query } = valid<{ query: z.infer<typeof forecastQuery> }>(res);
    res.json(await buildForecast(query.cropId, query.district, query.days));
  }),
);

const createBody = z.object({
  cropId: z.string().min(1).max(64),
  districtId: z.number().int(),
  pricePerKg: z.number().positive().max(100000),
});

pricesRouter.post(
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
    const row = await prisma.marketPrice.create({
      data: {
        cropId: crop.id,
        district: district.name,
        districtId: district.id,
        pricePerKg: body.pricePerKg,
        source: `AGENT:${currentUser(req).id}`,
        isDemo: false,
        recordedById: currentUser(req).id,
      },
    });
    broadcast("price:update", {
      id: row.id,
      cropId: crop.id,
      cropSlug: crop.slug,
      district: row.district,
      pricePerKg: row.pricePerKg,
      recordedAt: row.recordedAt,
    });
    res.status(201).json({ data: row });
  }),
);
