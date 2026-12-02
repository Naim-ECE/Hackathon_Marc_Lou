"use client";

import Link from "next/link";
import { useState } from "react";
import { GeoSelect, type GeoPicked, type GeoValue } from "@/components/GeoSelect";
import { Map } from "@/components/Map";
import { DemoBadge, Empty, ErrorBox, Loading, PageHeader, useAsync } from "@/components/StateViews";
import { apiFetch, imgUrl, type Paged, type Product, type ProductCategory } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const CATEGORIES: ProductCategory[] = ["SEED", "FERTILIZER", "PESTICIDE", "FEED", "TOOL"];

export default function ProductsPage() {
  const { t, fmtMoney } = useI18n();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [geo, setGeo] = useState<GeoValue>({});
  const [districtName, setDistrictName] = useState("");
  const [page, setPage] = useState(1);

  const list = useAsync(() => {
    const qs = new URLSearchParams({ page: String(page), limit: "12" });
    if (query) qs.set("q", query);
    if (category) qs.set("category", category);
    if (districtName) qs.set("district", districtName);
    return apiFetch<Paged<Product>>(`/products?${qs}`, { auth: false });
  }, [query, category, districtName, page]);

  const items = list.data?.data ?? [];
  const markers = items.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: `${p.name} (${p.district})`, href: `/products/${p.id}` }));
  const center: [number, number] = markers.length ? [markers[0].lat, markers[0].lng] : [23.8, 90.4];

  return (
    <div>
      <PageHeader title={t("products.title")} subtitle={t("products.subtitle")} />
      <div className="card mb-4 space-y-3">
        <div className="flex gap-2">
          <input className="input" placeholder={t("products.search")} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { setQuery(q); setPage(1); } }} />
          <button className="btn" onClick={() => { setQuery(q); setPage(1); }}>{t("common.search")}</button>
        </div>
        <div>
          <label className="label">{t("products.category")}</label>
          <select className="input" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">{t("common.all")}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}`)}</option>)}
          </select>
        </div>
        <GeoSelect level="district" value={geo} onChange={(v: GeoValue, p: GeoPicked) => { setGeo(v); setDistrictName(p.district?.name ?? ""); setPage(1); }} />
      </div>

      {list.loading ? <Loading /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : items.length === 0 ? <Empty /> : (
        <>
          <div className="mb-4"><Map center={center} zoom={7} markers={markers} /></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <Link key={p.id} href={`/products/${p.id}`} className="card transition hover:border-brand-500">
                {p.imageUrls[0] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={imgUrl(p.imageUrls[0], 400)} alt={p.name} className="mb-2 h-36 w-full rounded-lg object-cover" />}
                <h2 className="font-semibold">{p.name}</h2>
                <p className="text-sm text-gray-600">{t(`category.${p.category}`)} · {p.district}</p>
                <p className="mt-1 font-bold text-brand-700">{fmtMoney(p.price)} / {p.unit}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.verified && <span className="badge bg-green-100 text-green-800">{t("products.verified")}</span>}
                  {p.isDemo && <DemoBadge />}
                  <span className="badge bg-gray-100 text-gray-700">{t("products.stock")}: {p.stock}</span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
      {list.data && list.data.total > list.data.limit && (
        <div className="mt-4 flex justify-center gap-3">
          <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.prev")}</button>
          <button className="btn-secondary" disabled={page * list.data.limit >= list.data.total} onClick={() => setPage(page + 1)}>{t("common.next")}</button>
        </div>
      )}
    </div>
  );
}
