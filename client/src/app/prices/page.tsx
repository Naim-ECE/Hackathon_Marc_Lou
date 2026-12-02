"use client";

import { useState } from "react";
import { PriceChart } from "@/components/PriceChart";
import { DemoBadge, Empty, ErrorBox, Loading, PageHeader, useAsync } from "@/components/StateViews";
import { GeoSelect, type GeoPicked, type GeoValue } from "@/components/GeoSelect";
import { WeatherStrip } from "@/components/WeatherStrip";
import { apiFetch, type Crop, type Forecast, type GeoDistrict, type Paged, type PriceRow } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSocketEvent } from "@/lib/socket";

export default function PricesPage() {
  const { t, name, fmtDate, fmtMoney } = useI18n();
  const [cropId, setCropId] = useState("");
  const [geo, setGeo] = useState<GeoValue>({});
  const [district, setDistrict] = useState<GeoDistrict | undefined>();
  const [page, setPage] = useState(1);

  const crops = useAsync(() => apiFetch<{ data: Crop[] }>("/crops", { auth: false }), []);
  const prices = useAsync(() => {
    const qs = new URLSearchParams({ page: String(page), limit: "20" });
    if (cropId) qs.set("cropId", cropId);
    if (district) qs.set("district", district.name);
    return apiFetch<Paged<PriceRow> & { hasDemo: boolean }>(`/prices?${qs}`, { auth: false });
  }, [cropId, district?.name, page]);

  const canForecast = Boolean(cropId && district);
  const forecast = useAsync(async (): Promise<Forecast | { error: string } | null> => {
    if (!cropId || !district) return null;
    try {
      return await apiFetch<Forecast>(`/prices/forecast?cropId=${cropId}&district=${encodeURIComponent(district.name)}&days=7`, { auth: false });
    } catch (err) {
      return { error: err instanceof Error ? err.message : "error" };
    }
  }, [cropId, district?.name]);

  useSocketEvent("price:update", () => prices.reload());

  const onGeo = (v: GeoValue, p: GeoPicked): void => {
    setGeo(v);
    setDistrict(p.district);
    setPage(1);
  };
  const rows = prices.data?.data ?? [];
  const showDemo = rows.some((r) => r.isDemo);
  const fc = forecast.data && !("error" in forecast.data) ? forecast.data : null;

  return (
    <div>
      <PageHeader title={t("prices.title")} subtitle={t("prices.subtitle")} action={showDemo || fc?.isDemo ? <DemoBadge /> : undefined} />
      <div className="card mb-4 space-y-3">
        <div>
          <label className="label">{t("prices.crop")}</label>
          <select className="input" value={cropId} onChange={(e) => { setCropId(e.target.value); setPage(1); }}>
            <option value="">{t("common.all")}</option>
            {crops.data?.data.map((c) => (
              <option key={c.id} value={c.id}>{name(c)}</option>
            ))}
          </select>
        </div>
        <GeoSelect level="district" value={geo} onChange={onGeo} />
        {district && <WeatherStrip lat={district.lat} lng={district.lng} />}
      </div>

      {canForecast && (
        <div className="card mb-4">
          <h2 className="mb-2 font-semibold">{t("prices.forecast")}</h2>
          {forecast.loading ? <Loading /> : forecast.data && "error" in forecast.data ? (
            <p className="text-sm text-gray-600">{forecast.data.error}</p>
          ) : fc ? (
            <>
              <PriceChart history={fc.history} forecast={fc.forecast} />
              <p className="mt-2 text-xs text-gray-500">{t("prices.legend")}</p>
              <p className="mt-1 rounded bg-amber-50 p-2 text-xs text-amber-900">{fc.disclaimer}</p>
            </>
          ) : null}
        </div>
      )}

      {prices.loading ? <Loading /> : prices.error ? <ErrorBox message={prices.error} onRetry={prices.reload} /> : rows.length === 0 ? <Empty /> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-gray-100 text-left text-xs text-gray-600">
              <tr><th className="p-3">{t("prices.crop")}</th><th className="p-3">{t("geo.district")}</th><th className="p-3">{t("prices.perKg")}</th><th className="p-3">{t("prices.date")}</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3">{name(r.crop)}</td>
                  <td className="p-3">{r.district}</td>
                  <td className="p-3 font-medium">{fmtMoney(r.pricePerKg)}</td>
                  <td className="p-3">{fmtDate(r.recordedAt)}</td>
                  <td className="p-3">{r.isDemo && <DemoBadge />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {prices.data && prices.data.total > prices.data.limit && (
        <div className="mt-4 flex justify-center gap-3">
          <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.prev")}</button>
          <button className="btn-secondary" disabled={page * prices.data.limit >= prices.data.total} onClick={() => setPage(page + 1)}>{t("common.next")}</button>
        </div>
      )}
    </div>
  );
}
