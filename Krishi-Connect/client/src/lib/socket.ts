"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_URL, getIdToken } from "./api";

export type SocketStatus = "idle" | "connecting" | "connected" | "reconnecting";

let socket: Socket | null = null;
let status: SocketStatus = "idle";
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let manualAttempts = 0;
const statusListeners = new Set<() => void>();

function setStatus(next: SocketStatus): void {
  if (status === next) return;
  status = next;
  statusListeners.forEach((l) => l());
}

export function getSocket(): Socket {
  if (socket) return socket;
  const s = io(SOCKET_URL, {
    autoConnect: false,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 20_000,
    randomizationFactor: 0.5,
    // A function, so a fresh Firebase ID token is fetched on EVERY (re)connect attempt.
    auth: (cb) => {
      getIdToken(true)
        .then((token) => cb({ token: token ?? "" }))
        .catch(() => cb({ token: "" }));
    },
  });

  s.on("connect", () => {
    manualAttempts = 0;
    setStatus("connected");
  });
  s.on("disconnect", (reason) => {
    if (reason !== "io client disconnect") setStatus("reconnecting");
  });
  s.io.on("reconnect_attempt", () => setStatus("reconnecting"));
  s.on("connect_error", () => {
    setStatus("reconnecting");
    // When the server rejects the handshake, socket.io stops retrying; retry with backoff ourselves.
    if (!s.active && !retryTimer) {
      const delay = Math.min(30_000, 2000 * 2 ** manualAttempts++);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (socket) socket.connect();
      }, delay);
    }
  });
  socket = s;
  return s;
}

export function connectSocket(): void {
  const s = getSocket();
  if (s.connected || s.active) return;
  setStatus("connecting");
  s.connect();
}

export function disconnectSocket(): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  manualAttempts = 0;
  socket?.disconnect();
  setStatus("idle");
}

export function useSocketStatus(): SocketStatus {
  return useSyncExternalStore(
    (cb) => {
      statusListeners.add(cb);
      return () => {
        statusListeners.delete(cb);
      };
    },
    () => status,
    () => "idle" as SocketStatus,
  );
}

/** Subscribes to a server event for the lifetime of the component. */
export function useSocketEvent<T>(event: string, handler: (payload: T) => void): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const s = getSocket();
    const listener = (payload: T): void => ref.current(payload);
    s.on(event, listener);
    return () => {
      s.off(event, listener);
    };
  }, [event]);
}
