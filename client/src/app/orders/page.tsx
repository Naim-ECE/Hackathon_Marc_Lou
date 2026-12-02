"use client";

import Link from "next/link";
import { useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge, useAsync } from "@/components/StateViews";
import { apiFetch, type Bid, type Order, type Paged } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { useSocketEvent } from "@/lib/socket";

function OrdersInner() {
  const { t, name, fmtMoney, fmtDate, fmtNum } = useI18n();
  const { user } = useAuth();
  const orders = useAsync(() => apiFetch<Paged<Order>>("/orders/mine?limit=50", { auth: true }), []);
  const isBuyer = user?.role === "BUYER";
  const bids = useAsync(async () => (isBuyer ? apiFetch<Paged<Bid>>("/bids/mine?limit=50", { auth: true }) : null), [isBuyer]);
  const [target, setTarget] = useState<Bid | null>(null);
  const [address, setAddress] = useState("");
  const [method, setMethod] = useState<"COD" | "ONLINE">("COD");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useSocketEvent("order:status", () => orders.reload());
  useSocketEvent("order:paid", () => orders.reload());
  useSocketEvent("bid:updated", () => bids.reload());

  async function createFromBid(): Promise<void> {
    if (!target) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await apiFetch<{ data: Order }>("/orders", { method: "POST", auth: true, body: { type: "PRODUCE", bidId: target.id, paymentMethod: method, deliveryAddress: address } });
      if (method === "ONLINE") {
        const pay = await apiFetch<{ data: { gatewayPageUrl: string } }>("/payments/init", { method: "POST", auth: true, body: { orderId: res.data.id } });
        window.location.href = pay.data.gatewayPageUrl;
        return;
      }
      window.location.href = `/orders/${res.data.id}`;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  const acceptable = (bids.data?.data ?? []).filter((b) => b.status === "ACCEPTED" && !b.order);
  return (
    <div className="space-y-6">
      <PageHeader title={t("orders.title")} />
      {acceptable.length > 0 && (
        <div className="card">
          <h2 className="mb-2 font-semibold">{t("orders.acceptedBids")}</h2>
          <ul className="space-y-2">
            {acceptable.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{b.listing ? name(b.listing.crop) : ""} · {fmtMoney(b.pricePerKg)}/kg · {fmtNum(b.quantityKg)} kg</span>
                <button className="btn" onClick={() => setTarget(b)}>{t("orders.createOrder")}</button>
              </li>
            ))}
          </ul>
          {target && (
            <div className="mt-3 space-y-3 border-t pt-3">
              <div><label className="label">{t("orders.address")}</label><textarea className="input" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} /></div>
              <div><label className="label">{t("orders.payment")}</label>
                <select className="input" value={method} onChange={(e) => setMethod(e.target.value as "COD" | "ONLINE")}><option value="COD">{t("orders.cod")}</option><option value="ONLINE">{t("orders.online")}</option></select></div>
              {err && <ErrorBox message={err} />}
              <div className="flex gap-2"><button className="btn" disabled={busy || address.trim().length < 5} onClick={() => void createFromBid()}>{t("common.confirm")}</button><button className="btn-secondary" onClick={() => setTarget(null)}>{t("common.cancel")}</button></div>
            </div>
          )}
        </div>
      )}
      {orders.loading ? <Loading /> : orders.error ? <ErrorBox message={orders.error} onRetry={orders.reload} /> : (orders.data?.data.length ?? 0) === 0 ? <Empty /> : (
        <div className="space-y-3">
          {orders.data?.data.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="card block transition hover:border-brand-500">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{o.items.map((i) => i.name).join(", ")}</span>
                <StatusBadge status={o.status} />
              </div>
              <p className="mt-1 text-sm text-gray-600">{fmtMoney(o.totalAmount)} · {o.buyerId === user?.id ? t("orders.asBuyer") : t("orders.asSeller")} · {fmtDate(o.createdAt)}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return <RoleGuard><OrdersInner /></RoleGuard>;
}
