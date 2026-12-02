import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env";
import { asyncHandler, currentUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { ipnLimiter, paymentLimiter } from "../middleware/rateLimit";
import { validate, valid } from "../middleware/validate";
import { initPayment, processIpn } from "../services/payment.service";

export const paymentsRouter = Router();

const initBody = z.object({ orderId: z.string().min(1).max(64) });

paymentsRouter.post(
  "/init",
  paymentLimiter,
  requireAuth,
  validate({ body: initBody }),
  asyncHandler(async (req, res) => {
    const { body } = valid<{ body: z.infer<typeof initBody> }>(res);
    const result = await initPayment(currentUser(req), body.orderId);
    res.json({ data: result });
  }),
);

const ipnBody = z
  .object({ tran_id: z.string().min(1).max(100), val_id: z.string().max(100).optional(), status: z.string().min(1).max(40) })
  .passthrough();

// Public: SSLCommerz calls this server-to-server. Trust nothing until the validation API confirms it.
paymentsRouter.post(
  "/ipn",
  ipnLimiter,
  validate({ body: ipnBody }),
  asyncHandler(async (_req, res) => {
    const { body } = valid<{ body: z.infer<typeof ipnBody> }>(res);
    const result = await processIpn(body);
    res.json({ received: true, ...result });
  }),
);

const callbackBody = z.object({ tran_id: z.string().max(100).optional() }).passthrough();

function redirectHandler(outcome: "success" | "fail" | "cancel") {
  return asyncHandler(async (req, res) => {
    const body = callbackBody.parse(req.body ?? {});
    let orderId = "";
    if (body.tran_id) {
      const payment = await prisma.payment.findUnique({ where: { tranId: body.tran_id } });
      if (payment) {
        orderId = payment.orderId;
        // Success is only ever confirmed by the IPN; fail/cancel just record the outcome.
        if (outcome !== "success") {
          await prisma.payment.updateMany({
            where: { id: payment.id, status: "INITIATED" },
            data: { status: outcome === "cancel" ? "CANCELLED" : "FAILED" },
          });
        }
      }
    }
    const base = env.clientUrls[0];
    const qs = orderId ? `?orderId=${encodeURIComponent(orderId)}` : "";
    res.redirect(303, `${base}/payment/${outcome}${qs}`);
  });
}

paymentsRouter.post("/success", paymentLimiter, redirectHandler("success"));
paymentsRouter.post("/fail", paymentLimiter, redirectHandler("fail"));
paymentsRouter.post("/cancel", paymentLimiter, redirectHandler("cancel"));
