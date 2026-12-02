import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { smsLimiter } from "../middleware/rateLimit";
import { validate, valid } from "../middleware/validate";
import { handleInbound } from "../services/sms.service";

export const smsRouter = Router();

const inboundBody = z.object({ from: z.string().trim().min(5).max(20), text: z.string().trim().min(1).max(160) });

// Mock IVR/SMS webhook. Public by design (a real gateway would sign its calls).
smsRouter.post(
  "/inbound",
  smsLimiter,
  validate({ body: inboundBody }),
  asyncHandler(async (_req, res) => {
    const { body } = valid<{ body: z.infer<typeof inboundBody> }>(res);
    const reply = await handleInbound(body.from, body.text);
    res.json({ reply });
  }),
);
