import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import type { SocketUser } from "./auth";

const joinSchema = z.object({ orderId: z.string().min(1).max(64) });
const locationSchema = z.object({
  orderId: z.string().min(1).max(64),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
const chatSchema = z.object({ orderId: z.string().min(1).max(64), text: z.string().trim().min(1).max(500) });

type Ack = (res: { ok: boolean; error?: string }) => void;
const safeAck = (ack: unknown): Ack => (typeof ack === "function" ? (ack as Ack) : () => undefined);

async function loadOrder(orderId: string) {
  return prisma.order.findUnique({ where: { id: orderId }, select: { id: true, buyerId: true, sellerId: true, driverId: true } });
}

export function registerHandlers(_io: Server, socket: Socket): void {
  const user = socket.data.user as SocketUser;
  socket.join([`user:${user.id}`, `role:${user.role}`]);

  let lastLocationAt = 0;
  let lastChatAt = 0;

  socket.on("order:join", async (payload: unknown, ack?: unknown) => {
    const reply = safeAck(ack);
    const parsed = joinSchema.safeParse(payload);
    if (!parsed.success) return reply({ ok: false, error: "invalid payload" });
    const order = await loadOrder(parsed.data.orderId);
    const participant = order && (order.buyerId === user.id || order.sellerId === user.id || order.driverId === user.id);
    if (!order || !participant) return reply({ ok: false, error: "forbidden" });
    await socket.join(`order:${order.id}`);
    return reply({ ok: true });
  });

  socket.on("delivery:location", async (payload: unknown) => {
    if (user.role !== "DRIVER") return;
    const now = Date.now();
    if (now - lastLocationAt < 3000) return; // throttle: 1 per 3 s
    const parsed = locationSchema.safeParse(payload);
    if (!parsed.success) return;
    lastLocationAt = now;
    const order = await loadOrder(parsed.data.orderId);
    if (!order || order.driverId !== user.id) return;
    socket.to(`order:${order.id}`).emit("delivery:location", {
      orderId: order.id,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      at: new Date().toISOString(),
    });
  });

  socket.on("chat:message", async (payload: unknown) => {
    const now = Date.now();
    if (now - lastChatAt < 500) return;
    const parsed = chatSchema.safeParse(payload);
    if (!parsed.success) return;
    lastChatAt = now;
    const order = await loadOrder(parsed.data.orderId);
    const participant = order && (order.buyerId === user.id || order.sellerId === user.id || order.driverId === user.id);
    if (!order || !participant) return;
    // Relay only, never persisted.
    socket.nsp.to(`order:${order.id}`).emit("chat:message", {
      orderId: order.id,
      from: { id: user.id, name: user.name, role: user.role },
      text: parsed.data.text,
      at: new Date().toISOString(),
    });
  });
}
