import { Router } from "express";
import { z } from "zod";
import { asyncHandler, currentUser, HttpError } from "../lib/http";
import { cloudinaryImageUrl } from "../lib/validators";
import { requireAuth } from "../middleware/auth";
import { aiLimiter } from "../middleware/rateLimit";
import { validate, valid } from "../middleware/validate";
import { advisor, diagnoseFromUrl } from "../services/ai.service";
import { findDistrictByName } from "../services/geo.service";

export const aiRouter = Router();
aiRouter.use(requireAuth, aiLimiter);

const advisorBody = z.object({
  message: z.string().trim().min(1).max(1000),
  cropSlug: z.string().trim().min(1).max(60).optional(),
  district: z.string().trim().min(1).max(60).optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(1500) }))
    .max(6)
    .optional(),
});

aiRouter.post(
  "/advisor",
  validate({ body: advisorBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof advisorBody> }>(res);
    if (body.district && !findDistrictByName(body.district)) throw new HttpError(400, "Unknown district");
    const district = body.district ? findDistrictByName(body.district)?.name : undefined;
    res.json({ data: await advisor(currentUser(req).id, { ...body, district }) });
  }),
);

const diagnoseBody = z.object({ imageUrl: cloudinaryImageUrl, cropSlug: z.string().trim().min(1).max(60) });

aiRouter.post(
  "/diagnose",
  validate({ body: diagnoseBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof diagnoseBody> }>(res);
    res.json({ data: await diagnoseFromUrl(currentUser(req).id, body.imageUrl, body.cropSlug) });
  }),
);
