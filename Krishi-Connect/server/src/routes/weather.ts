import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { validate, valid } from "../middleware/validate";
import { getWeather } from "../services/weather.service";

export const weatherRouter = Router();

const query = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });

weatherRouter.get(
  "/",
  validate({ query }),
  asyncHandler(async (_req, res) => {
    const { query: q } = valid<{ query: z.infer<typeof query> }>(res);
    const days = await getWeather(q.lat, q.lng);
    if (!days) {
      res.json({ available: false, message: "Weather is temporarily unavailable.", days: [] });
      return;
    }
    res.json({ available: true, days });
  }),
);
