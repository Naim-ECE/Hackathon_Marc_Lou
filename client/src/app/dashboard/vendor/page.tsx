"use client";

import { useEffect, useState } from "react";
import { GeoSelect, useDistrictLookup, type GeoPicked, type GeoValue } from "@/components/GeoSelect";
import { ImageUploader } from "@/components/ImageUploader";
import { RoleGuard } from "@/components/RoleGuard";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge, useAsync } from "@/components/StateViews";
import { apiFetch, type Order, type Paged, type Product, type ProductCategory, type VendorProfile } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSocketEvent } from "@/lib/socket";

const CATEGORIES: ProductCategory[] = ["SEED", "FERTILIZER", "PESTICIDE", "FEED", "TOOL"];

function VendorInner() {
  const { t, fmtMoney } = useI18n();
  const lookup = useDistrictLookup();
  const profile = useAsync(() => apiFetch<{ data: VendorProfile | null }>("/vendor/profile", { auth: true }), []);
  const products = useAsync(() => apiFetch<Paged<Product>>("/vendor/products?limit=50", { auth: true }), []);
  const orders = useAsync(() => apiFetch<Paged<Order>>("/orders/mine?limit=20", { auth: true }), []);
  useSocketEvent("order:status", () => orders.reload());
  useSocketEvent("order:paid", () => orders.reload());

  const [shop, setShop] = useState("");
  const [address, setAddress] = useState("");
  const [geo, setGeo] = useState<GeoValue>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const p = profile.data?.data;
    if (p) { setShop(p.shopName); setAddress(p.address); }
  }, [profile.data]);

  async function saveProfile(): Promise<void> {
    setErr(null); setMsg(null);
    try {
      await apiFetch("/vendor/profile", { method: "POST", auth: true, body: { shopName: shop, address, districtId: geo.districtId, upazilaId: geo.upazilaId } });
      setMsg(t("common.saved"));
      profile.reload();
    } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }

  const [pName, setPName] = useState("");
  const [pCat, setPCat] = useState<ProductCategory>("FERTILIZER");
  const [pBrand, setPBrand] = useState("");
  const [pUnit, setPUnit] = useState("kg");
  const [pPrice, setPPrice] = useState("");
  const [pStock, setPStock] = useState("");
  const [pBatch, setPBatch] = useState("");
  const [pImgs, setPImgs] = useState<string[]>([]);

  async function addProduct(): Promise<void> {
    setErr(null); setMsg(null);
    try {
      await apiFetch("/products", { method: "POST", auth: true, body: { name: pName, category: pCat, brand: pBrand || undefined, unit: pUnit, price: Number(pPrice), stock: Number(pStock), batchNo: pBatch || undefined, imageUrls: pImgs } });
      setPName(""); setPBrand(""); setPPrice(""); setPStock(""); setPBatch(""); setPImgs([]);
      setMsg(t("common.saved"));
      products.reload();
    } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }
  async function remove(id: string): Promise<void> {
    if (!window.confirm(t("common.confirmDelete"))) return;
    try { await apiFetch(`/products/${id}`, { method: "DELETE", auth: true }); products.reload(); } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }
  async function setStock(p: Product): Promise<void> {
    const v = window.prompt(t("products.stock"), String(p.stock));
    if (v === null || !/^\d+$/.test(v)) return;
    try { await apiFetch(`/products/${p.id}`, { method: "PATCH", auth: true, body: { stock: Number(v) } }); products.reload(); } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }

  const sp = profile.data?.data;
  return (
    <div className="space-y-6">
      <PageHeader title={t("vendor.title")} />
      {err && <ErrorBox message={err} />}
      {msg && <p className="text-sm text-green-700">{msg}</p>}

      <section className="card space-y-3">
        <h2 className="font-semibold">{t("vendor.shop")}</h2>
        {profile.loading ? <Loading /> : (
          <>
            {sp && <p className="text-sm text-gray-600">{sp.shopName} · {sp.district}{sp.upazila ? `, ${sp.upazila}` : ""}</p>}
            <div><label className="label">{t("vendor.shopName")}</label><input className="input" value={shop} onChange={(e) => setShop(e.target.value)} /></div>
            <GeoSelect value={geo} onChange={(v: GeoValue, _p: GeoPicked) => setGeo(v)} required />
            {geo.districtId !== undefined && <p className="text-xs text-gray-500">{lookup(geo.districtId)?.name}</p>}
            <div><label className="label">{t("orders.address")}</label><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
            <button className="btn" disabled={shop.trim().length < 2 || address.trim().length < 3 || geo.districtId === undefined} onClick={() => void saveProfile()}>{t("common.save")}</button>
          </>
        )}
      </section>

      {sp && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t("vendor.addProduct")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">{t("vendor.productName")}</label><input className="input" value={pName} onChange={(e) => setPName(e.target.value)} /></div>
            <div><label className="label">{t("products.category")}</label><select className="input" value={pCat} onChange={(e) => setPCat(e.target.value as ProductCategory)}>{CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}`)}</option>)}</select></div>
            <div><label className="label">{t("vendor.brand")}</label><input className="input" value={pBrand} onChange={(e) => setPBrand(e.target.value)} /></div>
            <div><label className="label">{t("vendor.unit")}</label><input className="input" value={pUnit} onChange={(e) => setPUnit(e.target.value)} /></div>
            <div><label className="label">{t("vendor.price")}</label><input type="number" min={0} className="input" value={pPrice} onChange={(e) => setPPrice(e.target.value)} /></div>
            <div><label className="label">{t("products.stock")}</label><input type="number" min={0} className="input" value={pStock} onChange={(e) => setPStock(e.target.value)} /></div>
            <div><label className="label">{t("products.batch")}</label><input className="input" value={pBatch} onChange={(e) => setPBatch(e.target.value)} /></div>
          </div>
          <ImageUploader urls={pImgs} onChange={setPImgs} />
          <button className="btn" disabled={pName.trim().length < 2 || !(Number(pPrice) > 0) || pStock === ""} onClick={() => void addProduct()}>{t("vendor.addProduct")}</button>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">{t("vendor.myProducts")}</h2>
        {products.loading ? <Loading /> : (products.data?.data.length ?? 0) === 0 ? <Empty /> : (
          <div className="space-y-2">
            {products.data?.data.map((p) => (
              <div key={p.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{p.name} · {fmtMoney(p.price)}/{p.unit} · {t("products.stock")}: {p.stock} {p.verified ? `· ${t("products.verified")}` : `· ${t("vendor.unverified")}`}</span>
                <span className="flex gap-2"><button className="btn-secondary" onClick={() => void setStock(p)}>{t("products.stock")}</button><button className="btn-danger" onClick={() => void remove(p.id)}>{t("common.remove")}</button></span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">{t("orders.title")}</h2>
        {orders.loading ? <Loading /> : (orders.data?.data.length ?? 0) === 0 ? <Empty /> : orders.data?.data.map((o) => (
          <a key={o.id} href={`/orders/${o.id}`} className="card mb-2 flex items-center justify-between text-sm"><span>{o.items.map((i) => i.name).join(", ")} · {fmtMoney(o.totalAmount)}</span><StatusBadge status={o.status} /></a>
        ))}
      </section>
    </div>
  );
}

export default function VendorDashboard() {
  return <RoleGuard roles={["VENDOR"]}><VendorInner /></RoleGuard>;
}
