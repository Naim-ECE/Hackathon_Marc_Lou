import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler, currentUser, HttpError, idParam, pageArgs, pageQuery } from "../lib/http";
import { prisma } from "../lib/prisma";
import { cloudinaryImageUrl, money } from "../lib/validators";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validate, valid } from "../middleware/validate";
import { findDistrictById, findUpazilaById } from "../services/geo.service";

export const productsRouter = Router();
export const vendorRouter = Router();

const categoryEnum = z.enum(["SEED", "FERTILIZER", "PESTICIDE", "FEED", "TOOL"]);

const listQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(),
  category: categoryEnum.optional(),
  district: z.string().max(60).optional(),
  districtId: z.coerce.number().int().optional(),
  vendorId: z.string().max(64).optional(),
  verified: z.enum(["true", "false"]).optional(),
});

const publicSelect = {
  id: true,
  name: true,
  category: true,
  brand: true,
  unit: true,
  price: true,
  stock: true,
  batchNo: true,
  imageUrls: true,
  verified: true,
  isDemo: true,
  lat: true,
  lng: true,
  district: true,
  districtId: true,
  createdAt: true,
  vendorId: true,
  vendor: { select: { id: true, name: true, vendorProfile: { select: { shopName: true, district: true, upazila: true } } } },
} satisfies Prisma.ProductSelect;

productsRouter.get(
  "/",
  validate({ query: listQuery }),
  asyncHandler(async (_req, res) => {
    const { query } = valid<{ query: z.infer<typeof listQuery> }>(res);
    const where: Prisma.ProductWhereInput = {
      ...(query.q ? { name: { contains: query.q, mode: "insensitive" } } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.district ? { district: query.district } : {}),
      ...(query.districtId ? { districtId: query.districtId } : {}),
      ...(query.vendorId ? { vendorId: query.vendorId } : {}),
      ...(query.verified ? { verified: query.verified === "true" } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.product.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query), select: publicSelect }),
      prisma.product.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

productsRouter.get(
  "/:id",
  validate({ params: idParam }),
  asyncHandler(async (_req, res) => {
    const { params } = valid<{ params: z.infer<typeof idParam> }>(res);
    const data = await prisma.product.findUnique({ where: { id: params.id }, select: publicSelect });
    if (!data) throw new HttpError(404, "Product not found");
    res.json({ data });
  }),
);

const productBody = z.object({
  name: z.string().trim().min(2).max(120),
  category: categoryEnum,
  brand: z.string().trim().max(80).optional(),
  unit: z.string().trim().min(1).max(20),
  price: money,
  stock: z.number().int().min(0).max(1_000_000),
  batchNo: z.string().trim().max(60).optional(),
  imageUrls: z.array(cloudinaryImageUrl).max(5).default([]),
});

productsRouter.post(
  "/",
  requireAuth,
  requireRole("VENDOR"),
  validate({ body: productBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof productBody> }>(res);
    const me = currentUser(req);
    const profile = await prisma.vendorProfile.findUnique({ where: { userId: me.id } });
    if (!profile) throw new HttpError(400, "Create your shop profile before listing products");
    const data = await prisma.product.create({
      data: {
        ...body,
        vendorId: me.id,
        lat: profile.lat,
        lng: profile.lng,
        district: profile.district,
        districtId: profile.districtId,
        isDemo: false,
        verified: false,
      },
    });
    res.status(201).json({ data });
  }),
);

const productPatch = productBody.partial();

productsRouter.patch(
  "/:id",
  requireAuth,
  requireRole("VENDOR"),
  validate({ params: idParam, body: productPatch }),
  asyncHandler(async (req, res) => {
    const { params, body } = valid<{ params: z.infer<typeof idParam>; body: z.infer<typeof productPatch> }>(res);
    const existing = await prisma.product.findUnique({ where: { id: params.id } });
    if (!existing || existing.vendorId !== currentUser(req).id) throw new HttpError(404, "Product not found");
    // Editing price/batch invalidates a previous admin verification.
    const resetVerify = body.price !== undefined || body.batchNo !== undefined || body.name !== undefined;
    const data = await prisma.product.update({ where: { id: existing.id }, data: { ...body, ...(resetVerify ? { verified: false } : {}) } });
    res.json({ data });
  }),
);

productsRouter.delete(
  "/:id",
  requireAuth,
  requireRole("VENDOR"),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { params } = valid<{ params: z.infer<typeof idParam> }>(res);
    const existing = await prisma.product.findUnique({ where: { id: params.id } });
    if (!existing || existing.vendorId !== currentUser(req).id) throw new HttpError(404, "Product not found");
    await prisma.product.delete({ where: { id: existing.id } });
    res.status(204).end();
  }),
);

const verifyBody = z.object({ verified: z.boolean() });
productsRouter.patch(
  "/:id/verify",
  requireAuth,
  requireRole("ADMIN"),
  validate({ params: idParam, body: verifyBody }),
  asyncHandler(async (_req, res) => {
    const { params, body } = valid<{ params: z.infer<typeof idParam>; body: z.infer<typeof verifyBody> }>(res);
    const data = await prisma.product.update({ where: { id: params.id }, data: { verified: body.verified } });
    res.json({ data });
  }),
);

/* ---------- /api/vendor ---------- */

vendorRouter.use(requireAuth, requireRole("VENDOR"));

vendorRouter.get(
  "/profile",
  asyncHandler(async (req, res) => {
    const data = await prisma.vendorProfile.findUnique({ where: { userId: currentUser(req).id } });
    res.json({ data });
  }),
);

vendorRouter.get(
  "/products",
  validate({ query: pageQuery }),
  asyncHandler(async (req, res) => {
    const { query } = valid<{ query: z.infer<typeof pageQuery> }>(res);
    const where = { vendorId: currentUser(req).id };
    const [data, total] = await Promise.all([
      prisma.product.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query) }),
      prisma.product.count({ where }),
    ]);
    res.json({ data, page: query.page, limit: query.limit, total });
  }),
);

const profileBody = z.object({
  shopName: z.string().trim().min(2).max(100),
  districtId: z.number().int(),
  upazilaId: z.number().int().optional(),
  address: z.string().trim().min(3).max(200),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

vendorRouter.post(
  "/profile",
  validate({ body: profileBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof profileBody> }>(res);
    const district = findDistrictById(body.districtId);
    if (!district) throw new HttpError(400, "Unknown district");
    const upazila = body.upazilaId === undefined ? undefined : findUpazilaById(body.upazilaId);
    if (body.upazilaId !== undefined && (!upazila || upazila.districtId !== district.id)) {
      throw new HttpError(400, "Upazila does not belong to this district");
    }
    const me = currentUser(req);
    const fields = {
      shopName: body.shopName,
      district: district.name,
      districtId: district.id,
      upazila: upazila?.name ?? "",
      address: body.address,
      lat: body.lat ?? district.lat,
      lng: body.lng ?? district.lng,
    };
    const data = await prisma.vendorProfile.upsert({ where: { userId: me.id }, update: fields, create: { userId: me.id, ...fields } });
    // Keep product locations in sync with the shop location.
    await prisma.product.updateMany({
      where: { vendorId: me.id, isDemo: false },
      data: { lat: fields.lat, lng: fields.lng, district: fields.district, districtId: fields.districtId },
    });
    res.json({ data });
  }),
);
