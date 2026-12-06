import axios from "axios";
import { randomBytes } from "crypto";
import { Prisma, type User } from "@prisma/client";
import { env } from "../config/env";
import { HttpError } from "../lib/http";
import { emitTo } from "../lib/io";
import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";
import { commissionFor, notifyOrder, orderInclude, totalFromItems } from "./order.service";

const BASE = (): string => (env.SSLCOMMERZ_IS_LIVE ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com");

interface InitResponse {
  status?: string;
  failedreason?: string;
  GatewayPageURL?: string;
}

interface ValidationResponse {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  currency_type?: string;
}

function requirePayments(): { storeId: string; storePassword: string; publicUrl: string } {
  if (!env.features.payments) throw new HttpError(503, "Online payments are not configured");
  return {
    storeId: env.SSLCOMMERZ_STORE_ID as string,
    storePassword: env.SSLCOMMERZ_STORE_PASSWORD as string,
    publicUrl: env.SERVER_PUBLIC_URL as string,
  };
}

export async function initPayment(user: User, orderId: string): Promise<{ gatewayPageUrl: string; tranId: string }> {
  const cfg = requirePayments();
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || order.buyerId !== user.id) throw new HttpError(404, "Order not found");
  if (order.paymentMethod !== "ONLINE") throw new HttpError(400, "This order is cash on delivery");
  if (order.status !== "CREATED" && order.status !== "PAYMENT_PENDING") throw new HttpError(409, `Order is ${order.status}`);

  // Amount is always recomputed on the server from the stored line items.
  const total = totalFromItems(order.items);
  if (total.lte(0)) throw new HttpError(409, "Order total is invalid");
  const tranId = `KC${Date.now()}${randomBytes(4).toString("hex").toUpperCase()}`;

  await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: { status: "PAYMENT_PENDING", totalAmount: total, commissionAmount: commissionFor(total) },
    }),
    prisma.payment.create({ data: { orderId: order.id, tranId, amount: total, currency: "BDT", status: "INITIATED" } }),
  ]);

  const form = new URLSearchParams({
    store_id: cfg.storeId,
    store_passwd: cfg.storePassword,
    total_amount: total.toFixed(2),
    currency: "BDT",
    tran_id: tranId,
    success_url: `${cfg.publicUrl}/api/payments/success`,
    fail_url: `${cfg.publicUrl}/api/payments/fail`,
    cancel_url: `${cfg.publicUrl}/api/payments/cancel`,
    ipn_url: `${cfg.publicUrl}/api/payments/ipn`,
    shipping_method: "NO",
    product_name: `Krishi Connect order ${order.id}`.slice(0, 100),
    product_category: "Agriculture",
    product_profile: "general",
    cus_name: user.name,
    cus_email: user.email,
    cus_add1: order.deliveryAddress.slice(0, 100),
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
    cus_phone: user.phone ?? "01700000000",
  });

  try {
    const res = await axios.post<InitResponse>(`${BASE()}/gwprocess/v4/api.php`, form.toString(), {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: 15_000,
    });
    if (res.data.status !== "SUCCESS" || !res.data.GatewayPageURL) {
      logger.error("SSLCommerz init rejected", res.data.failedreason);
      await prisma.payment.update({ where: { tranId }, data: { status: "FAILED" } });
      throw new HttpError(502, "The payment gateway rejected the request");
    }
    return { gatewayPageUrl: res.data.GatewayPageURL, tranId };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    logger.error("SSLCommerz init failed", err instanceof Error ? err.message : err);
    await prisma.payment.update({ where: { tranId }, data: { status: "FAILED" } });
    throw new HttpError(502, "Could not reach the payment gateway");
  }
}

export async function validateWithGateway(valId: string): Promise<ValidationResponse> {
  const cfg = requirePayments();
  const res = await axios.get<ValidationResponse>(`${BASE()}/validator/api/validationserverAPI.php`, {
    params: { val_id: valId, store_id: cfg.storeId, store_passwd: cfg.storePassword, format: "json" },
    timeout: 15_000,
  });
  return res.data;
}

export interface IpnBody {
  tran_id: string;
  val_id?: string;
  status: string;
  [key: string]: unknown;
}

/** Idempotent. Returns whether this call performed the PAID transition. */
export async function processIpn(body: IpnBody): Promise<{ processed: boolean; reason?: string }> {
  const payment = await prisma.payment.findUnique({ where: { tranId: body.tran_id }, include: { order: { include: { items: true } } } });
  if (!payment) throw new HttpError(404, "Unknown transaction");
  if (payment.status === "SUCCESS") return { processed: false, reason: "already processed" };

  const gatewayStatus = body.status.toUpperCase();
  if (gatewayStatus !== "VALID" && gatewayStatus !== "VALIDATED") {
    const next = gatewayStatus === "CANCELLED" ? "CANCELLED" : "FAILED";
    await prisma.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: next } });
    return { processed: false, reason: `gateway status ${gatewayStatus}` };
  }
  if (!body.val_id) throw new HttpError(400, "val_id is required");

  const v = await validateWithGateway(body.val_id);
  const validStatus = v.status === "VALID" || v.status === "VALIDATED";
  const expected = totalFromItems(payment.order.items);
  const amountOk = v.amount !== undefined && new Prisma.Decimal(v.amount).toFixed(2) === new Prisma.Decimal(payment.amount).toFixed(2);
  const totalOk = expected.toFixed(2) === new Prisma.Decimal(payment.amount).toFixed(2);
  const currencyOk = (v.currency_type ?? v.currency) === "BDT" && payment.currency === "BDT";
  const tranOk = v.tran_id === payment.tranId;
  if (!validStatus || !amountOk || !totalOk || !currencyOk || !tranOk) {
    logger.warn("IPN validation mismatch", { tranId: payment.tranId, validStatus, amountOk, totalOk, currencyOk, tranOk });
    throw new HttpError(400, "Payment validation failed");
  }

  const paid = await prisma.$transaction(async (tx) => {
    const res = await tx.payment.updateMany({
      where: { id: payment.id, status: { not: "SUCCESS" } },
      data: { status: "SUCCESS", valId: body.val_id, gatewayPayload: v as unknown as Prisma.InputJsonValue },
    });
    if (res.count !== 1) return false;
    await tx.order.updateMany({ where: { id: payment.orderId, status: { in: ["CREATED", "PAYMENT_PENDING"] } }, data: { status: "PAID" } });
    return true;
  });
  if (!paid) return { processed: false, reason: "already processed" };

  const order = await prisma.order.findUniqueOrThrow({ where: { id: payment.orderId }, include: orderInclude });
  notifyOrder(order, "order:paid");
  emitTo(`user:${order.buyerId}`, "order:status", { orderId: order.id, status: order.status });
  return { processed: true };
}
