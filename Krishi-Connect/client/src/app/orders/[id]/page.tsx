"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Map } from "@/components/Map";
import { OrderTimeline } from "@/components/OrderTimeline";
import { RoleGuard } from "@/components/RoleGuard";
import { ErrorBox, Loading, PageHeader, StatusBadge, useAsync } from "@/components/StateViews";
import { apiFetch, type Order } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { getSocket, useSocketEvent, useSocketStatus } from "@/lib/socket";

interface ChatMsg { orderId: string; from: { id: string; name: string; role: string }; text: string; at: string }

function OrderInner() {
  const { id } = useParams<{ id: string }>();
  const { t, fmtMoney, fmtDate, fmtNum } = useI18n();
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => apiFetch<{ data: Order }>(`/orders/${id}`, { auth: true }), [id]);
  const socketStatus = useSocketStatus();
  const [driverPos, setDriverPos] = useState<[number, number] | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [payErr, setPayErr] = useState<string | null>(null);

  // (Re)join the order room on every (re)connect.
  useEffect(() => {
    const s = getSocket();
    const join = (): void => { s.emit("order:join", { orderId: id }); };
    if (s.connected) join();
    s.on("connect", join);
    return () => { s.off("connect", join); };
  }, [id, socketStatus === "connected"]); // eslint-disable-line react-hooks/exhaustive-deps

  useSocketEvent<{ orderId: string }>("order:status", (p) => { if (p.orderId === id) reload(); });
  useSocketEvent<{ orderId: string }>("order:paid", (p) => { if (p.orderId === id) reload(); });
  useSocketEvent<{ orderId: string; lat: number; lng: number }>("delivery:location", (p) => { if (p.orderId === id) setDriverPos([p.lat, p.lng]); });
  useSocketEvent<ChatMsg>("chat:message", (m) => { if (m.orderId === id) setChat((c) => [...c.slice(-99), m]); });

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "Not found"} onRetry={reload} />;
  const o = data.data;
  const canPay = user?.id === o.buyerId && o.paymentMethod === "ONLINE" && (o.status === "CREATED" || o.status === "PAYMENT_PENDING");

  async function pay(): Promise<void> {
    setPayBusy(true);
    setPayErr(null);
    try {
      const res = await apiFetch<{ data: { gatewayPageUrl: string } }>("/payments/init", { method: "POST", auth: true, body: { orderId: o.id } });
      window.location.href = res.data.gatewayPageUrl;
    } catch (e) {
      setPayErr(e instanceof Error ? e.message : "Error");
      setPayBusy(false);
    }
  }
  function send(): void {
    const value = text.trim();
    if (!value) return;
    getSocket().emit("chat:message", { orderId: o.id, text: value });
    setText("");
  }
  const mapCenter: [number, number] | null = driverPos ?? (o.deliveryLat !== null && o.deliveryLng !== null ? [o.deliveryLat, o.deliveryLng] : null);
  const markers = [
    ...(driverPos ? [{ id: "driver", lat: driverPos[0], lng: driverPos[1], label: t("orders.driver") }] : []),
    ...(o.deliveryLat !== null && o.deliveryLng !== null ? [{ id: "dest", lat: o.deliveryLat, lng: o.deliveryLng, label: t("orders.address") }] : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={`${t("orders.order")} #${o.id.slice(-6)}`} subtitle={fmtDate(o.createdAt)} action={<StatusBadge status={o.status} />} />
      <div className="card space-y-3">
        <OrderTimeline status={o.status} cod={o.paymentMethod === "COD"} />
        <ul className="divide-y text-sm">
          {o.items.map((i) => <li key={i.id} className="flex justify-between py-1"><span>{i.name} × {fmtNum(i.quantity)}</span><span>{fmtMoney(Number(i.unitPrice) * i.quantity)}</span></li>)}
        </ul>
        <p className="text-sm">{t("orders.total")}: <b>{fmtMoney(o.totalAmount)}</b> · {o.paymentMethod === "COD" ? t("orders.cod") : t("orders.online")}</p>
        <p className="text-sm text-gray-600">{t("orders.address")}: {o.deliveryAddress}</p>
        <p className="text-sm text-gray-600">{t("orders.buyer")}: {o.buyer.name} · {t("orders.seller")}: {o.seller.name}{o.driver ? ` · ${t("orders.driver")}: ${o.driver.name}` : ""}</p>
        {canPay && (<>{payErr && <ErrorBox message={payErr} />}<button className="btn" disabled={payBusy} onClick={() => void pay()}>{t("orders.payNow")}</button></>)}
      </div>
      {mapCenter && (
        <div className="card"><h2 className="mb-2 font-semibold">{t("orders.liveLocation")}</h2>
          <Map center={mapCenter} zoom={12} markers={markers} />
          {!driverPos && <p className="mt-2 text-xs text-gray-500">{t("orders.noLocation")}</p>}
        </div>
      )}
      <div className="card">
        <h2 className="mb-2 font-semibold">{t("orders.chat")}</h2>
        <div className="mb-2 max-h-60 space-y-1 overflow-y-auto rounded-lg bg-gray-50 p-2 text-sm">
          {chat.length === 0 && <p className="text-gray-400">{t("orders.chatEmpty")}</p>}
          {chat.map((m, i) => <p key={`${m.at}-${i}`}><b>{m.from.name}</b>: {m.text}</p>)}
        </div>
        <div className="flex gap-2"><input className="input" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} /><button className="btn" onClick={send}>{t("common.send")}</button></div>
      </div>
    </div>
  );
}

export default function OrderPage() {
  return <RoleGuard><OrderInner /></RoleGuard>;
}
