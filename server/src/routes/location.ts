import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler, HttpError } from "../lib/http";
import { prisma } from "../lib/prisma";
import { validate, valid } from "../middleware/validate";

export const locationRouter = Router();

const query = z.object({
  type: z.enum(["products", "listings"]),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(500).default(25),
  districtId: z.coerce.number().int().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

const publicListingSelect = {
  id: true,
  farmerName: true,
  quantityKg: true,
  askPricePerKg: true,
  district: true,
  lat: true,
  lng: true,
  imageUrls: true,
  status: true,
  crop: { select: { slug: true, nameEn: true, nameBn: true } },
} satisfies Prisma.ListingSelect;

locationRouter.get(
  "/nearby",
  validate({ query }),
  asyncHandler(async (_req, res) => {
    const { query: q } = valid<{ query: z.infer<typeof query> }>(res);

    if (q.districtId !== undefined) {
      const data =
        q.type === "products"
          ? await prisma.product.findMany({
              where: { districtId: q.districtId, stock: { gt: 0 } },
              orderBy: { createdAt: "desc" },
              take: q.limit,
              select: { id: true, name: true, category: true, unit: true, price: true, stock: true, imageUrls: true, lat: true, lng: true, district: true, verified: true, isDemo: true },
            })
          : await prisma.listing.findMany({
              where: { districtId: q.districtId, status: "OPEN" },
              orderBy: { createdAt: "desc" },
              take: q.limit,
              select: publicListingSelect,
            });
      res.json({ data });
      return;
    }

    if (q.lat === undefined || q.lng === undefined) throw new HttpError(400, "Provide lat and lng, or districtId");
    const { lat, lng, radiusKm, limit } = q;

    // Haversine distance in SQL (no PostGIS). All values are bound parameters.
    const data =
      q.type === "products"
        ? await prisma.$queryRaw(Prisma.sql`
            SELECT * FROM (
              SELECT p.id, p.name, p.category, p.unit, p.price, p.stock, p."imageUrls", p.lat, p.lng, p.district, p.verified, p."isDemo",
                (6371 * acos(LEAST(1, GREATEST(-1,
                  cos(radians(${lat}::float8)) * cos(radians(p.lat)) * cos(radians(p.lng) - radians(${lng}::float8))
                  + sin(radians(${lat}::float8)) * sin(radians(p.lat))
                )))) AS "distanceKm"
              FROM "Product" p
              WHERE p.stock > 0
            ) t
            WHERE t."distanceKm" <= ${radiusKm}::float8
            ORDER BY t."distanceKm" ASC
            LIMIT ${limit}::int`)
        : await prisma.$queryRaw(Prisma.sql`
            SELECT * FROM (
              SELECT l.id, l."farmerName", l."quantityKg", l."askPricePerKg", l.district, l.lat, l.lng, l."imageUrls", l.status,
                c.slug AS "cropSlug", c."nameEn" AS "cropNameEn", c."nameBn" AS "cropNameBn",
                (6371 * acos(LEAST(1, GREATEST(-1,
                  cos(radians(${lat}::float8)) * cos(radians(l.lat)) * cos(radians(l.lng) - radians(${lng}::float8))
                  + sin(radians(${lat}::float8)) * sin(radians(l.lat))
                )))) AS "distanceKm"
              FROM "Listing" l
              JOIN "Crop" c ON c.id = l."cropId"
              WHERE l.status = 'OPEN'::"ListingStatus"
            ) t
            WHERE t."distanceKm" <= ${radiusKm}::float8
            ORDER BY t."distanceKm" ASC
            LIMIT ${limit}::int`);
    res.json({ data });
  }),
);
