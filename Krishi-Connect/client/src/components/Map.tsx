"use client";

import dynamic from "next/dynamic";

// Leaflet touches `window`, so it must never render on the server.
export const Map = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="skeleton h-64 w-full rounded-xl sm:h-80" />,
});
export type { MapMarker } from "./MapView";
