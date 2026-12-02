"use client";

import dynamic from "next/dynamic";

// Leaflet touches `window`, so it must never render on the server.
export const Map = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-xl bg-gray-200" />,
});
export type { MapMarker } from "./MapView";
