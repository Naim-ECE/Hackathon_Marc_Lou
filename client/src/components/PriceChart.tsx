"use client";

import type { PricePoint } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

/** Inline SVG line chart: solid line = history, dashed line = forecast. */
export function PriceChart({ history, forecast }: { history: PricePoint[]; forecast: PricePoint[] }) {
  const { t, fmtNum } = useI18n();
  const all = [...history, ...forecast];
  if (all.length < 2) return null;

  const W = 640;
  const H = 240;
  const pad = { l: 48, r: 12, t: 12, b: 28 };
  const prices = all.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const x = (i: number): number => pad.l + (i / (all.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number): number => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b);

  const path = (points: PricePoint[], offset: number): string =>
    points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i + offset).toFixed(1)},${y(p.price).toFixed(1)}`).join(" ");

  const lastHistory = history[history.length - 1];
  const bridge = forecast.length
    ? `M${x(history.length - 1).toFixed(1)},${y(lastHistory.price).toFixed(1)} ${forecast
        .map((p, i) => `L${x(history.length + i).toFixed(1)},${y(p.price).toFixed(1)}`)
        .join(" ")}`
    : "";

  const ticks = [min, min + span / 2, max];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("prices.chartLabel")}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#e5e7eb" />
          <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#6b7280">
            {fmtNum(v, 1)}
          </text>
        </g>
      ))}
      <text x={pad.l} y={H - 8} fontSize="11" fill="#6b7280">
        {history[0].date}
      </text>
      <text x={W - pad.r} y={H - 8} textAnchor="end" fontSize="11" fill="#6b7280">
        {all[all.length - 1].date}
      </text>
      <path d={path(history, 0)} fill="none" stroke="#16874a" strokeWidth="2" />
      {bridge && <path d={bridge} fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="6 4" />}
    </svg>
  );
}
