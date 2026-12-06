import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { env, need } from "@/lib/env";
import { ApiError, handle, json } from "@/lib/http";
import { packForVariant, parseEvent, verifySignature } from "@/lib/lemonsqueezy";

export const dynamic = "force-dynamic";

/**
 * Lemon Squeezy webhook. Credits are granted ONLY here, after the HMAC signature of the raw body checks out.
 * Idempotent: lsOrderId is unique, so a retried delivery can never grant credits twice.
 */
export const POST = handle(async (req: NextRequest) => {
  const { LEMONSQUEEZY_WEBHOOK_SECRET } = need("LEMONSQUEEZY_WEBHOOK_SECRET");
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-signature"), LEMONSQUEEZY_WEBHOOK_SECRET)) {
    throw new ApiError(401, "Invalid signature", "BAD_SIGNATURE");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Invalid JSON");
  }
  const event = parseEvent(payload);
  if (!event) throw new ApiError(400, "Unrecognised payload");

  if (event.name === "order_created") {
    if (event.status !== "paid") return json({ ignored: "not paid" });
    if (event.testMode && !env().acceptTestOrders) return json({ ignored: "test order" });
    const pack = event.variantId ? packForVariant(event.variantId) : null;
    if (!pack) {
      console.error("Webhook for an unknown variant", event.variantId, event.orderId);
      return json({ ignored: "unknown variant" });
    }
    const user =
      (event.userId ? await db.user.findUnique({ where: { id: event.userId } }) : null) ??
      (event.email ? await db.user.upsert({ where: { email: event.email }, update: {}, create: { email: event.email } }) : null);
    if (!user) return json({ ignored: "no user" });

    try {
      await db.$transaction([
        db.purchase.create({
          data: {
            lsOrderId: event.orderId,
            userId: user.id,
            email: event.email || user.email,
            pack: pack.id,
            credits: pack.credits,
            amountCents: event.amountCents,
            currency: event.currency,
            testMode: event.testMode,
          },
        }),
        db.user.update({ where: { id: user.id }, data: { credits: { increment: pack.credits } } }),
      ]);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return json({ duplicate: true });
      throw err;
    }
    return json({ ok: true });
  }

  if (event.name === "order_refunded") {
    const purchase = await db.purchase.findUnique({ where: { lsOrderId: event.orderId } });
    if (!purchase || purchase.refundedAt) return json({ ok: true });
    await db.$transaction(async (tx) => {
      const claimed = await tx.purchase.updateMany({ where: { id: purchase.id, refundedAt: null }, data: { refundedAt: new Date() } });
      if (claimed.count !== 1) return;
      const user = await tx.user.findUniqueOrThrow({ where: { id: purchase.userId } });
      const take = Math.min(user.credits, purchase.credits); // never go below zero
      if (take > 0) await tx.user.update({ where: { id: user.id }, data: { credits: { decrement: take } } });
    });
    return json({ ok: true });
  }

  return json({ ignored: event.name });
});
