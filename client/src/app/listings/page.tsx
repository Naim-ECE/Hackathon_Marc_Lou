"use client";

import Link from "next/link";
import { useState } from "react";
import { GeoSelect, type GeoPicked, type GeoValue } from "@/components/GeoSelect";
import { DemoBadge, Empty, ErrorBox, Loading, PageHeader, useAsync } from "@/components/StateViews";
import { apiFetch, imgUrl, type Crop, type Listing, type Paged } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSocketEvent } from "@/lib/socket";

export default function ListingsPage() {
  const { t, name, fmtMoney, fmtNum } = useI18n();
  const [cropId, setCropId] = useState("");
  const [geo, setGeo] = useState<GeoValue>({});
  const [districtName, setDistrictName] = useState("");
  const [page, setPage] = useState(1);
  const crops = useAsync(() => apiFetch<{ data: Crop[] }>("/crops", { auth: false }), []);
  const list = useAsync(() => {
    const qs = new URLSearchParams({ page: String(page), limit: "12" });
    if (cropId) qs.set("cropId", cropId);
    if (districtName) qs.set("district", districtName);
    return apiFetch<Paged<Listing>>(`/listings?${qs}`, { auth: false });
  }, [cropId, districtName, page]);

  useSocketEvent("listing:new", () => list.reload());
  const items = list.data?.data ?? [];

  return (
    <div>
      <PageHeader title={t("listings.title")} subtitle={t("listings.subtitle")} />
      <div className="card mb-4 space-y-3">
        <div>
          <label className="label">{t("prices.crop")}</label>
          <select className="input" value={cropId} onChange={(e) => { setCropId(e.target.value); setPage(1); }}>
            <option value="">{t("common.all")}</option>
            {crops.data?.data.map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}
          </select>
        </div>
        <GeoSelect level="district" value={geo} onChange={(v: GeoValue, p: GeoPicked) => { setGeo(v); setDistrictName(p.district?.name ?? ""); setPage(1); }} />
      </div>
      {list.loading ? <Loading /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : items.length === 0 ? <Empty /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((l) => (
            <Link key={l.id} href={`/listings/${l.id}`} className="card transition hover:border-brand-500">
              {l.imageUrls[0] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={imgUrl(l.imageUrls[0], 400)} alt="" className="mb-2 h-36 w-full rounded-lg object-cover" />}
              <h2 className="font-semibold">{name(l.crop)}</h2>
              <p className="text-sm text-gray-600">{l.district} · {fmtNum(l.quantityKg)} kg</p>
              <p className="mt-1 font-bold text-brand-700">{fmtMoney(l.askPricePerKg)} / kg</p>
              {l.isDemo && <DemoBadge />}
            </Link>
          ))}
        </div>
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
