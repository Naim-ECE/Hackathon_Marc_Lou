"use client";

import Link from "next/link";
import { useState } from "react";
import { GeoSelect, type GeoPicked, type GeoValue } from "@/components/GeoSelect";
import { ImageUploader } from "@/components/ImageUploader";
import { RoleGuard } from "@/components/RoleGuard";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge, useAsync } from "@/components/StateViews";
import { apiFetch, type Bid, type Crop, type Listing, type Paged } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSocketEvent } from "@/lib/socket";

function AgentInner() {
  const { t, name, fmtMoney, fmtNum } = useI18n();
  const crops = useAsync(() => apiFetch<{ data: Crop[] }>("/crops", { auth: false }), []);
  const mine = useAsync(() => apiFetch<Paged<Listing>>("/listings/mine?limit=50", { auth: true }), []);
  const incoming = useAsync(() => apiFetch<Paged<Bid>>("/bids/incoming?limit=50", { auth: true }), []);
  useSocketEvent("bid:new", () => { incoming.reload(); mine.reload(); });

  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [farmer, setFarmer] = useState("");
  const [phone, setPhone] = useState("");
  const [cropId, setCropId] = useState("");
  const [qty, setQty] = useState("");
  const [ask, setAsk] = useState("");
  const [geo, setGeo] = useState<GeoValue>({});
  const [imgs, setImgs] = useState<string[]>([]);

  const [pCrop, setPCrop] = useState("");
  const [pGeo, setPGeo] = useState<GeoValue>({});
  const [pPrice, setPPrice] = useState("");

  async function create(): Promise<void> {
    setErr(null); setMsg(null);
    try {
      await apiFetch("/listings", { method: "POST", auth: true, body: { farmerName: farmer, farmerPhone: phone, cropId, quantityKg: Number(qty), askPricePerKg: Number(ask), districtId: geo.districtId, imageUrls: imgs } });
      setFarmer(""); setPhone(""); setQty(""); setAsk(""); setImgs([]);
      setMsg(t("common.saved")); mine.reload();
    } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }
  async function postPrice(): Promise<void> {
    setErr(null); setMsg(null);
    try {
      await apiFetch("/prices", { method: "POST", auth: true, body: { cropId: pCrop, districtId: pGeo.districtId, pricePerKg: Number(pPrice) } });
      setPPrice(""); setMsg(t("common.saved"));
    } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }
  async function decide(id: string, status: "ACCEPTED" | "REJECTED"): Promise<void> {
    try { await apiFetch(`/bids/${id}`, { method: "PATCH", auth: true, body: { status } }); incoming.reload(); mine.reload(); } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }
  async function cancel(id: string): Promise<void> {
    try { await apiFetch(`/listings/${id}`, { method: "PATCH", auth: true, body: { status: "CANCELLED" } }); mine.reload(); } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }

  const phoneOk = /^(?:\+?88)?01[3-9]\d{8}$/.test(phone);
  return (
    <div className="space-y-6">
      <PageHeader title={t("agent.title")} />
      {err && <ErrorBox message={err} />}
      {msg && <p className="text-sm text-green-700">{msg}</p>}

      <section className="card space-y-3">
        <h2 className="font-semibold">{t("agent.newListing")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">{t("agent.farmerName")}</label><input className="input" value={farmer} onChange={(e) => setFarmer(e.target.value)} /></div>
          <div><label className="label">{t("agent.farmerPhone")}</label><input className="input" inputMode="tel" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div><label className="label">{t("prices.crop")}</label><select className="input" value={cropId} onChange={(e) => setCropId(e.target.value)}><option value="">{t("geo.select")}</option>{crops.data?.data.map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}</select></div>
          <div><label className="label">{t("agent.qty")}</label><input type="number" min={0} className="input" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          <div><label className="label">{t("agent.ask")}</label><input type="number" min={0} step="0.01" className="input" value={ask} onChange={(e) => setAsk(e.target.value)} /></div>
        </div>
        <GeoSelect level="district" value={geo} onChange={(v: GeoValue, _p: GeoPicked) => setGeo(v)} required />
        <ImageUploader urls={imgs} onChange={setImgs} />
        <button className="btn" disabled={farmer.trim().length < 2 || !phoneOk || !cropId || !(Number(qty) > 0) || !(Number(ask) > 0) || geo.districtId === undefined} onClick={() => void create()}>{t("agent.publish")}</button>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">{t("agent.postPrice")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">{t("prices.crop")}</label><select className="input" value={pCrop} onChange={(e) => setPCrop(e.target.value)}><option value="">{t("geo.select")}</option>{crops.data?.data.map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}</select></div>
          <div><label className="label">{t("prices.perKg")}</label><input type="number" min={0} step="0.01" className="input" value={pPrice} onChange={(e) => setPPrice(e.target.value)} /></div>
        </div>
        <GeoSelect level="district" value={pGeo} onChange={(v: GeoValue, _p: GeoPicked) => setPGeo(v)} required />
        <button className="btn" disabled={!pCrop || pGeo.districtId === undefined || !(Number(pPrice) > 0)} onClick={() => void postPrice()}>{t("agent.submitPrice")}</button>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">{t("agent.incomingBids")}</h2>
        {incoming.loading ? <Loading /> : (incoming.data?.data.length ?? 0) === 0 ? <Empty /> : incoming.data?.data.map((b) => (
          <div key={b.id} className="card mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{b.listing ? name(b.listing.crop) : ""} · {b.buyer?.name} · {fmtMoney(b.pricePerKg)}/kg · {fmtNum(b.quantityKg)} kg</span>
            {b.status === "PENDING" ? <span className="flex gap-2"><button className="btn" onClick={() => void decide(b.id, "ACCEPTED")}>{t("common.accept")}</button><button className="btn-secondary" onClick={() => void decide(b.id, "REJECTED")}>{t("common.reject")}</button></span> : <StatusBadge status={b.status} />}
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">{t("agent.myListings")}</h2>
        {mine.loading ? <Loading /> : (mine.data?.data.length ?? 0) === 0 ? <Empty /> : mine.data?.data.map((l) => (
          <div key={l.id} className="card mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <Link href={`/listings/${l.id}`} className="font-medium text-brand-700">{name(l.crop)} · {l.district} · {fmtNum(l.quantityKg)} kg · {fmtMoney(l.askPricePerKg)}/kg</Link>
            <span className="flex items-center gap-2"><StatusBadge status={l.status} />{l.status === "OPEN" && <button className="btn-secondary" onClick={() => void cancel(l.id)}>{t("common.cancel")}</button>}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

export default function AgentDashboard() {
  return <RoleGuard roles={["AGENT"]}><AgentInner /></RoleGuard>;
}
