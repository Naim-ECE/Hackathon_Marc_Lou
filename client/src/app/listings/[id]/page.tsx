"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { Map } from "@/components/Map";
import { DemoBadge, ErrorBox, Loading, PageHeader, StatusBadge, useAsync } from "@/components/StateViews";
import { apiFetch, imgUrl, type Bid, type Listing } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

export default function ListingDetail() {
  const { id } = useParams<{ id: string }>();
  const { t, name, fmtMoney, fmtNum, fmtDate } = useI18n();
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => apiFetch<{ data: Listing }>(`/listings/${id}`, { auth: false }), [id]);
  const isOwner = Boolean(user && data && data.data.agentId === user.id);
  const bids = useAsync(async () => (isOwner ? apiFetch<{ data: Bid[] }>(`/listings/${id}/bids`, { auth: true }) : { data: [] as Bid[] }), [id, isOwner]);
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "Not found"} onRetry={reload} />;
  const l = data.data;

  async function placeBid(): Promise<void> {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch("/bids", { method: "POST", auth: true, body: { listingId: l.id, pricePerKg: Number(price), quantityKg: Number(qty) } });
      setMsg({ ok: true, text: t("listings.bidSent") });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }
  async function decide(bidId: string, status: "ACCEPTED" | "REJECTED"): Promise<void> {
    try {
      await apiFetch(`/bids/${bidId}`, { method: "PATCH", auth: true, body: { status } });
      bids.reload();
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Error" });
    }
  }

  return (
    <div>
      <PageHeader title={name(l.crop)} subtitle={`${l.district} · ${fmtNum(l.quantityKg)} kg`} action={l.isDemo ? <DemoBadge /> : <StatusBadge status={l.status} />} />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card space-y-3">
          {l.imageUrls.map((u) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={u} src={imgUrl(u, 700)} alt="" className="w-full rounded-lg" />)}
          <p className="text-2xl font-bold text-brand-700">{fmtMoney(l.askPricePerKg)} / kg</p>
          <p className="text-sm text-gray-600">{t("listings.farmer")}: {l.farmerName}{l.agent ? ` · ${t("listings.agent")}: ${l.agent.name}` : ""}</p>
          <Map center={[l.lat, l.lng]} zoom={10} markers={[{ id: l.id, lat: l.lat, lng: l.lng, label: l.district }]} height={220} />
        </div>
        <div className="space-y-4">
          {l.status === "OPEN" && !isOwner && (
            <div className="card space-y-3">
              <h2 className="font-semibold">{t("listings.placeBid")}</h2>
              {!user ? <p className="text-sm text-gray-600">{t("common.loginRequired")}</p> : user.role !== "BUYER" ? <p className="text-sm text-gray-600">{t("products.buyerOnly")}</p> : (
                <>
                  <div><label className="label">{t("listings.bidPrice")}</label><input type="number" min={0} step="0.01" className="input" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
                  <div><label className="label">{t("listings.bidQty")}</label><input type="number" min={0} max={l.quantityKg} className="input" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
                  {msg && (msg.ok ? <p className="text-sm text-green-700">{msg.text}</p> : <ErrorBox message={msg.text} />)}
                  <button className="btn w-full" disabled={busy || !(Number(price) > 0) || !(Number(qty) > 0)} onClick={() => void placeBid()}>{t("listings.submitBid")}</button>
                </>
              )}
            </div>
          )}
          {isOwner && (
            <div className="card">
              <h2 className="mb-2 font-semibold">{t("listings.bids")}</h2>
              {bids.loading ? <Loading /> : (bids.data?.data.length ?? 0) === 0 ? <p className="text-sm text-gray-500">{t("common.empty")}</p> : (
                <ul className="space-y-2">
                  {bids.data?.data.map((b) => (
                    <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 p-2 text-sm">
                      <span>{b.buyer?.name} · {fmtMoney(b.pricePerKg)}/kg · {fmtNum(b.quantityKg)} kg · {fmtDate(b.createdAt)}</span>
                      {b.status === "PENDING" && l.status === "OPEN" ? (
                        <span className="flex gap-2"><button className="btn" onClick={() => void decide(b.id, "ACCEPTED")}>{t("common.accept")}</button><button className="btn-secondary" onClick={() => void decide(b.id, "REJECTED")}>{t("common.reject")}</button></span>
                      ) : <StatusBadge status={b.status} />}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
