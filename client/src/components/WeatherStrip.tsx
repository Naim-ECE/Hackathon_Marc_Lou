"use client";

import { apiFetch, type WeatherDay } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useAsync } from "./StateViews";

/** Optional strip: renders nothing if the weather call fails. */
export function WeatherStrip({ lat, lng }: { lat: number; lng: number }) {
  const { t, fmtNum } = useI18n();
  const { data } = useAsync(
    () => apiFetch<{ available: boolean; days: WeatherDay[] }>(`/weather?lat=${lat}&lng=${lng}`, { auth: false }),
    [lat, lng],
  );
  if (!data || !data.available || data.days.length === 0) return null;
  return (
    <div className="grid grid-cols-3 gap-2 text-center text-xs">
      {data.days.map((d) => (
        <div key={d.date} className="rounded-lg bg-sky-50 p-2">
          <div className="font-medium text-sky-900">{d.date.slice(5)}</div>
          <div>
            {d.tempMinC !== null ? fmtNum(d.tempMinC, 0) : "–"}° / {d.tempMaxC !== null ? fmtNum(d.tempMaxC, 0) : "–"}°C
          </div>
          <div>
            {t("weather.rain")}: {d.precipitationMm !== null ? fmtNum(d.precipitationMm, 1) : "–"} mm
          </div>
          <div>
            {t("weather.wind")}: {d.windMaxKmh !== null ? fmtNum(d.windMaxKmh, 0) : "–"} km/h
          </div>
        </div>
      ))}
    </div>
  );
}
