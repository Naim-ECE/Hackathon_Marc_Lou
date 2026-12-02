import { Prisma, type Order, type OrderStatus, type User } from "@prisma/client";
import { z } from "zod";
import { env } from "../config/env";
import { HttpError } from "../lib/http";
import { emitTo } from "../lib/io";
import { prisma } from "../lib/prisma";

export const orderInputSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("INPUT"),
    paymentMethod: z.enum(["COD", "ONLINE"]),
    deliveryAddress: z.string().trim().min(5).max(300),
    deliveryLat: z.number().min(-90).max(90).optional(),
    deliveryLng: z.number().min(-180).max(180).optional(),
    items: z
      .array(z.object({ productId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(100000) }))
      .min(1)
      .max(30),
  }),
  z.object({
    type: z.literal("PRODUCE"),
    paymentMethod: z.enum(["COD", "ONLINE"]),
    deliveryAddress: z.string().trim().min(5).max(300),
    deliveryLat: z.number().min(-90).max(90).optional(),
    deliveryLng: z.number().min(-180).max(180).optional(),
    bidId: z.string().min(1).max(64),
  }),
]);
export type OrderInput = z.infer<typeof orderInputSchema>;

export function commissionFor(total: Prisma.Decimal): Prisma.Decimal {
  return total.mul(env.COMMISSION_PERCENT).div(100).toDecimalPlaces(2);
}

/** Recomputes the order total from the stored line items (prices snapshotted server-side). */
export function totalFromItems(items: { quantity: number; unitPrice: Prisma.Decimal }[]): Prisma.Decimal {
  return items.reduce((sum, i) => sum.add(new Prisma.Decimal(i.unitPrice).mul(i.quantity)), new Prisma.Decimal(0)).toDecimalPlaces(2);
}

export const orderInclude = {
  items: true,
  buyer: { select: { id: true, name: true, phone: true } },
  seller: { select: { id: true, name: true, phone: true } },
  driver: { select: { id: true, name: true, phone: true } },
  payments: { orderBy: { createdAt: "desc" as const }, take: 3, select: { id: true, tranId: true, status: true, amount: true, createdAt: true } },
} satisfies Prisma.OrderInclude;

export function notifyOrder(order: Pick<Order, "id" | "buyerId" | "sellerId" | "driverId" | "status">, event = "order:status"): void {
  const rooms = [`user:${order.buyerId}`, `user:${order.sellerId}`, `order:${order.id}`];
  if (order.driverId) rooms.push(`user:${order.driverId}`);
  emitTo(rooms, event, { orderId: order.id, status: order.status });
}

export function isParticipant(user: User, order: Pick<Order, "buyerId" | "sellerId" | "driverId">): boolean {
  return user.role === "ADMIN" || order.buyerId === user.id || order.sellerId === user.id || order.driverId === user.id;
}

export async function createOrder(buyer: User, input: OrderInput) {
  if (input.type === "INPUT") {
    const wanted = new Map<string, number>();
    for (const it of input.items) wanted.set(it.productId, (wanted.get(it.productId) ?? 0) + it.quantity);

    const products = await prisma.product.findMany({
      where: { id: { in: [...wanted.keys()] } },
      include: { vendor: { select: { id: true, status: true, role: true } } },
    });
    if (products.length !== wanted.size) throw new HttpError(404, "One or more products were not found");
    if (new Set(products.map((p) => p.vendorId)).size > 1) {
      throw new HttpError(400, "An order can only contain products from one vendor");
    }
    const vendor = products[0].vendor;
    if (vendor.id === buyer.id) throw new HttpError(400, "You cannot buy your own products");
    if (vendor.status !== "ACTIVE" || vendor.role !== "VENDOR") throw new HttpError(409, "This vendor is not active");
    if (products.some((p) => p.isDemo)) throw new HttpError(409, "Demo products cannot be ordered");

    const lines = products.map((p) => ({
      productId: p.id,
      name: p.name,
      quantity: wanted.get(p.id) as number,
      unitPrice: p.price,
    }));
    const total = totalFromItems(lines);

    const order = await prisma.$transaction(async (tx) => {
      for (const line of lines) {
        const res = await tx.product.updateMany({
          where: { id: line.productId, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        if (res.count !== 1) throw new HttpError(409, `Not enough stock for ${line.name}`);
      }
      return tx.order.create({
        data: {
          type: "INPUT",
          buyerId: buyer.id,
          sellerId: vendor.id,
          status: "CREATED",
          paymentMethod: input.paymentMethod,
          totalAmount: total,
          commissionAmount: commissionFor(total),
          deliveryAddress: input.deliveryAddress,
          deliveryLat: input.deliveryLat,
          deliveryLng: input.deliveryLng,
          items: { create: lines },
        },
        include: orderInclude,
      });
    });
    notifyOrder(order);
    return order;
  }

  const bid = await prisma.bid.findUnique({
    where: { id: input.bidId },
    include: { listing: { include: { crop: true } }, order: { select: { id: true } } },
  });
  if (!bid || bid.buyerId !== buyer.id) throw new HttpError(404, "Bid not found");
  if (bid.status !== "ACCEPTED") throw new HttpError(409, "Only an accepted bid can be ordered");
  if (bid.order) throw new HttpError(409, "An order already exists for this bid");
  if (bid.listing.isDemo) throw new HttpError(409, "Demo listings cannot be ordered");
  if (bid.listing.status === "CANCELLED" || bid.listing.status === "SOLD") throw new HttpError(409, "Listing is no longer available");

  const lines = [{ productId: undefined, name: bid.listing.crop.nameEn, quantity: bid.quantityKg, unitPrice: bid.pricePerKg }];
  const total = totalFromItems(lines);
  const order = await prisma.order.create({
    data: {
      type: "PRODUCE",
      buyerId: buyer.id,
      sellerId: bid.listing.agentId,
      status: "CREATED",
      paymentMethod: input.paymentMethod,
      totalAmount: total,
      commissionAmount: commissionFor(total),
      deliveryAddress: input.deliveryAddress,
      deliveryLat: input.deliveryLat,
      deliveryLng: input.deliveryLng,
      listingId: bid.listingId,
      bidId: bid.id,
      items: { create: lines.map((l) => ({ name: l.name, quantity: l.quantity, unitPrice: l.unitPrice })) },
    },
    include: orderInclude,
  });
  notifyOrder(order);
  return order;
}

const DRIVER_TARGETS: OrderStatus[] = ["PICKED_UP", "IN_TRANSIT", "DELIVERED"];

export async function driverUpdateStatus(driver: User, orderId: string, next: OrderStatus) {
  if (!DRIVER_TARGETS.includes(next)) throw new HttpError(400, "Drivers may only set PICKED_UP, IN_TRANSIT or DELIVERED");
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.driverId !== driver.id) throw new HttpError(403, "This order is not assigned to you");

  const readyForPickup = order.status === "PAID" || (order.status === "CREATED" && order.paymentMethod === "COD");
  const allowed =
    (next === "PICKED_UP" && readyForPickup) ||
    (next === "IN_TRANSIT" && order.status === "PICKED_UP") ||
    (next === "DELIVERED" && order.status === "IN_TRANSIT");
  if (!allowed) throw new HttpError(409, `Cannot move order from ${order.status} to ${next}`);

  const codPaidNow = next === "DELIVERED" && order.paymentMethod === "COD";
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: next } });
    if (res.count !== 1) throw new HttpError(409, "Order status changed, please refresh");
    if (codPaidNow) {
      // COD: cash is collected on delivery, so the payment is recorded as SUCCESS now.
      await tx.payment.upsert({
        where: { tranId: `COD-${order.id}` },
        update: {},
        create: {
          orderId: order.id,
          tranId: `COD-${order.id}`,
          amount: order.totalAmount,
          status: "SUCCESS",
          gatewayPayload: { method: "COD", confirmedByDriverId: driver.id },
        },
      });
    }
    if (next === "DELIVERED" && order.listingId) {
      await tx.listing.update({ where: { id: order.listingId }, data: { status: "SOLD" } });
    }
    return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
  });
  notifyOrder(updated);
  if (codPaidNow) notifyOrder(updated, "order:paid");
  return updated;
}

export async function assignDriver(orderId: string, driverId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new HttpError(404, "Order not found");
  if (order.status === "CANCELLED" || order.status === "DELIVERED") throw new HttpError(409, "Order is closed");
  if (order.paymentMethod === "ONLINE" && order.status !== "PAID") throw new HttpError(409, "Online order is not paid yet");
  if (order.status === "PICKED_UP" || order.status === "IN_TRANSIT") throw new HttpError(409, "Order is already on its way");
  const driver = await prisma.user.findUnique({ where: { id: driverId } });
  if (!driver || driver.role !== "DRIVER" || driver.status !== "ACTIVE") throw new HttpError(400, "Driver not found or not active");

  const updated = await prisma.order.update({ where: { id: orderId }, data: { driverId }, include: orderInclude });
  emitTo(`user:${driverId}`, "delivery:assigned", { orderId, deliveryAddress: updated.deliveryAddress });
  notifyOrder(updated);
  return updated;
}
