import type { Socket } from "socket.io";
import { firebaseAuth } from "../lib/firebase";
import { prisma } from "../lib/prisma";

export interface SocketUser {
  id: string;
  name: string;
  role: string;
}

/** io.use middleware: verifies the Firebase ID token and loads role/status from the DB. */
export async function socketAuth(socket: Socket, next: (err?: Error) => void): Promise<void> {
  try {
    const token = (socket.handshake.auth as { token?: unknown } | undefined)?.token;
    if (typeof token !== "string" || !token) return next(new Error("unauthorized"));
    const decoded = await firebaseAuth.verifyIdToken(token);
    if (decoded.uid.startsWith("demo_")) return next(new Error("unauthorized"));
    const user = await prisma.user.findUnique({ where: { firebaseUid: decoded.uid } });
    if (!user || user.firebaseUid.startsWith("demo_")) return next(new Error("unauthorized"));
    if (user.status === "SUSPENDED") return next(new Error("suspended"));
    const data: SocketUser = { id: user.id, name: user.name, role: user.role };
    socket.data.user = data;
    return next();
  } catch {
    return next(new Error("unauthorized"));
  }
}
