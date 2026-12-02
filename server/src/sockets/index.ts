import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { env } from "../config/env";
import { setIo } from "../lib/io";
import { socketAuth } from "./auth";
import { registerHandlers } from "./handlers";

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: env.clientUrls, methods: ["GET", "POST"], credentials: true },
    transports: ["websocket", "polling"],
  });
  io.use((socket, next) => {
    void socketAuth(socket, next);
  });
  io.on("connection", (socket) => registerHandlers(io, socket));
  setIo(io);
  return io;
}
