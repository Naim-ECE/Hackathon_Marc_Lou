"use client";

import { useEffect, useRef, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge, useAsync } from "@/components/StateViews";
import { apiFetch, type Order, type OrderStatus, type Paged } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { getSocket, useSocketEvent } from "@/lib/socket";

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { PAID: "PICKED_UP", CREATED: "PICKED_UP", PICKED_UP: "IN_TRANSIT", IN_TRANSIT: "DELIVERED" };

function DriverInner() {
  const { t, fmtMoney } = useI18n();
  const orders = useAsync(() => apiFetch<Paged<Order>>("/orders/assigned?limit=50", { auth: true }), []);
  const [err, setErr] = useState<string | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  useSocketEvent("delivery:assigned", () => orders.reload());

  function stopSharing(): void {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(null);
  }
  useEffect(() => stopSharing, []);

  function share(orderId: string): void {
    if (!navigator.geolocation) return setErr(t("driver.noGeo"));
    stopSharing();
    getSocket().emit("order:join", { orderId });
    setSharing(orderId);
    // The server throttles to one update per 3 s; extra fixes are simply dropped.
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => getSocket().emit("delivery:location", { orderId, lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setErr(t("driver.noGeo")),
      { enableHighAccuracy: true, maximumAge: 3000 },
    );
  }

  async function advance(o: Order, status: OrderStatus): Promise<void> {
    setErr(null);
    try {
      await apiFetch(`/orders/${o.id}/status`, { method: "PATCH", auth: true, body: { status } });
      if (status === "DELIVERED" && sharing === o.id) stopSharing();
      orders.reload();
    } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("driver.title")} />
      {err && <ErrorBox message={err} />}
      {orders.loading ? <Loading /> : orders.error ? <ErrorBox message={orders.error} onRetry={orders.reload} /> : (orders.data?.data.length ?? 0) === 0 ? <Empty message={t("driver.none")} /> : orders.data?.data.map((o) => {
        const next = NEXT[o.status] && !(o.status === "CREATED" && o.paymentMethod !== "COD") ? NEXT[o.status] : undefined;
        return (
          <div key={o.id} className="card space-y-2 text-sm">
            <div className="flex items-center justify-between"><span className="font-medium">#{o.id.slice(-6)} · {o.items.map((i) => i.name).join(", ")}</span><StatusBadge status={o.status} /></div>
            <p>{t("orders.address")}: {o.deliveryAddress}</p>
            <p>{t("orders.buyer")}: {o.buyer.name}{o.buyer.phone ? ` · ${o.buyer.phone}` : ""} · {o.paymentMethod === "COD" ? `${t("orders.cod")}: ${fmtMoney(o.totalAmount)}` : t("orders.online")}</p>
            <div className="flex flex-wrap gap-2">
              {next && <button className="btn" onClick={() => void advance(o, next)}>{t(`driver.mark.${next}`)}</button>}
              {(o.status === "PICKED_UP" || o.status === "IN_TRANSIT") && (sharing === o.id ? <button className="btn-secondary" onClick={stopSharing}>{t("driver.stopShare")}</button> : <button className="btn-secondary" onClick={() => share(o.id)}>{t("driver.share")}</button>)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function DriverDashboard() {
  return <RoleGuard roles={["DRIVER"]}><DriverInner /></RoleGuard>;
}
