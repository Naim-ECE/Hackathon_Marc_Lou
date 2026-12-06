"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import Link from "next/link";
import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

// Bundlers break Leaflet's default icon lookup, so point it at the imported assets explicitly.
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x.src,
  iconUrl: markerIcon.src,
  shadowUrl: markerShadow.src,
});

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  href?: string;
}

/** Re-measures the map whenever its box changes (list reloads, orientation, sidebar toggles). */
function Resizer() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);
    const timer = setTimeout(() => map.invalidateSize(), 250);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [map]);
  return null;
}

/**
 * Moves the view only when the set of markers (or the fallback center) really changes.
 * Depending on primitive values, not on a fresh array every render, keeps the user's pan/zoom.
 */
function Viewport({ markers, lat, lng, zoom }: { markers: MapMarker[]; lat: number; lng: number; zoom: number }) {
  const map = useMap();
  const key = markers.map((m) => `${m.id}:${m.lat}:${m.lng}`).join("|");
  useEffect(() => {
    if (markers.length > 1) {
      map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number])), { padding: [32, 32], maxZoom: 12 });
    } else {
      map.setView([lat, lng], zoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key, lat, lng, zoom]);
  return null;
}

export default function MapView({
  center,
  zoom = 8,
  markers,
  height = 320,
}: {
  center: [number, number];
  zoom?: number;
  markers: MapMarker[];
  height?: number;
}) {
  return (
    // isolate + z-0 + overflow-hidden + paint containment: Leaflet's internal z-indexes (up to 1000)
    // can never escape this box, so the map cannot cover lists, menus or the sticky header.
    <div
      className="relative isolate z-0 w-full max-w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-100"
      style={{ height: `min(${height}px, 65vh)`, contain: "layout paint" }}
    >
      <MapContainer center={center} zoom={zoom} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Resizer />
        <Viewport markers={markers} lat={center[0]} lng={center[1]} zoom={zoom} />
        {markers.map((m) => (
          <Marker key={m.id} position={[m.lat, m.lng]}>
            <Popup>{m.href ? <Link href={m.href}>{m.label}</Link> : m.label}</Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
