import { Router } from "express";
import { z } from "zod";
import { getDistricts, getDivisions, getUpazilas } from "../services/geo.service";
import { validate, valid } from "../middleware/validate";

export const geoRouter = Router();

geoRouter.use((_req, res, next) => {
  res.set("Cache-Control", "public, max-age=86400");
  next();
});

geoRouter.get("/divisions", (_req, res) => {
  res.json({ data: getDivisions() });
});

const districtQuery = z.object({ divisionId: z.coerce.number().int().optional() });
geoRouter.get("/districts", validate({ query: districtQuery }), (_req, res) => {
  const { query } = valid<{ query: z.infer<typeof districtQuery> }>(res);
  res.json({ data: getDistricts(query.divisionId) });
});

const upazilaQuery = z.object({ districtId: z.coerce.number().int().optional() });
geoRouter.get("/upazilas", validate({ query: upazilaQuery }), (_req, res) => {
  const { query } = valid<{ query: z.infer<typeof upazilaQuery> }>(res);
  res.json({ data: getUpazilas(query.districtId) });
});
