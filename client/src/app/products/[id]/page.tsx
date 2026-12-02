"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Map } from "@/components/Map";
import { DemoBadge, ErrorBox, Loading, PageHeader, useAsync } from "@/components/StateViews";
import { apiFetch, imgUrl, type Order, type Product } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const { t, fmtMoney } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const { data, loading, error, reload } = useAsync(() => apiFetch<{ data: Product }>(`/products/${id}`, { auth: false }), [id]);
  const [qty, setQty] = useState(1);
  const [address, setAddress] = useState("");
  const [method, setMethod] = useState<"COD" | "ONLINE">("COD");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "Not found"} onRetry={reload} />;
  const p = data.data;

  async function order(): Promise<void> {
    setBusy(true);
    setErr(null);
    try {
      const res = await apiFetch<{ data: Order }>("/orders", { method: "POST", auth: true, body: { type: "INPUT", paymentMethod: method, deliveryAddress: address, items: [{ productId: p.id, quantity: qty }] } });
      if (method === "ONLINE") {
        const pay = await apiFetch<{ data: { gatewayPageUrl: string } }>("/payments/init", { method: "POST", auth: true, body: { orderId: res.data.id } });
        window.location.href = pay.data.gatewayPageUrl;
        return;
      }
      router.push(`/orders/${res.data.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader title={p.name} subtitle={`${t(`category.${p.category}`)}${p.brand ? ` · ${p.brand}` : ""}`} action={p.isDemo ? <DemoBadge /> : undefined} />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card space-y-3">
          {p.imageUrls.map((u) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={u} src={imgUrl(u, 700)} alt={p.name} className="w-full rounded-lg" />)}
          <p className="text-2xl font-bold text-brand-700">{fmtMoney(p.price)} / {p.unit}</p>
          <p className="text-sm">{t("products.stock")}: {p.stock}{p.batchNo ? ` · ${t("products.batch")}: ${p.batchNo}` : ""}</p>
          {p.vendor?.vendorProfile && <p className="text-sm text-gray-600">{p.vendor.vendorProfile.shopName}, {p.district}</p>}
          {p.verified && <span className="badge bg-green-100 text-green-800">{t("products.verified")}</span>}
          <Map center={[p.lat, p.lng]} zoom={10} markers={[{ id: p.id, lat: p.lat, lng: p.lng, label: p.name }]} height={220} />
        </div>
        <div className="card space-y-3">
          <h2 className="font-semibold">{t("products.orderTitle")}</h2>
          {!user ? <p className="text-sm text-gray-600">{t("common.loginRequired")}</p> : user.role !== "BUYER" ? <p className="text-sm text-gray-600">{t("products.buyerOnly")}</p> : p.isDemo ? <p className="text-sm text-amber-800">{t("products.demoNoOrder")}</p> : (
            <>
              <div><label className="label">{t("products.qty")}</label><input type="number" min={1} max={p.stock} className="input" value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} /></div>
              <div><label className="label">{t("orders.address")}</label><textarea className="input" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} /></div>
              <div><label className="label">{t("orders.payment")}</label>
                <select className="input" value={method} onChange={(e) => setMethod(e.target.value as "COD" | "ONLINE")}>
                  <option value="COD">{t("orders.cod")}</option><option value="ONLINE">{t("orders.online")}</option>
                </select></div>
              <p className="text-sm">{t("orders.total")}: <b>{fmtMoney(Number(p.price) * qty)}</b></p>
              {err && <ErrorBox message={err} />}
              <button className="btn w-full" disabled={busy || address.trim().length < 5 || qty > p.stock} onClick={() => void order()}>{busy ? t("common.loading") : t("products.order")}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
