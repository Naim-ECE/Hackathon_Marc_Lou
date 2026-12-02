import { prisma } from "../lib/prisma";
import { HttpError } from "../lib/http";

export const FORECAST_DISCLAIMER =
  "This is a simple statistical estimate based on past prices (moving average plus linear trend). It is not financial advice and not a guarantee of future prices.";

export interface PricePoint {
  date: string;
  price: number;
}

export interface ForecastResult {
  history: PricePoint[];
  forecast: PricePoint[];
  method: "moving-average + linear trend";
  slopePerDay: number;
  isDemo: boolean;
  disclaimer: string;
}

const DAY_MS = 86_400_000;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const dayNumber = (isoDate: string): number => Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS);

/** Ordinary least squares on (x, y). Returns slope and intercept. */
export function ols(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: meanY - slope * meanX };
}

export async function buildForecast(cropId: string, district: string, days: number): Promise<ForecastResult> {
  const since = new Date(Date.now() - 60 * DAY_MS);
  const rows = await prisma.marketPrice.findMany({
    where: { cropId, district, recordedAt: { gte: since } },
    select: { pricePerKg: true, recordedAt: true, isDemo: true },
    orderBy: { recordedAt: "asc" },
  });

  const daily = new Map<string, { sum: number; count: number }>();
  let isDemo = false;
  for (const row of rows) {
    if (row.isDemo) isDemo = true;
    const key = row.recordedAt.toISOString().slice(0, 10);
    const slot = daily.get(key) ?? { sum: 0, count: 0 };
    slot.sum += Number(row.pricePerKg);
    slot.count += 1;
    daily.set(key, slot);
  }

  const history: PricePoint[] = [...daily.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, v]) => ({ date, price: round2(v.sum / v.count) }));

  if (history.length < 14) {
    throw new HttpError(
      422,
      `Not enough price data for a forecast: need at least 14 days of prices in the last 60 days, found ${history.length}.`,
    );
  }

  const last14 = history.slice(-14);
  const x0 = dayNumber(last14[0].date);
  const xs = last14.map((p) => dayNumber(p.date) - x0);
  const ys = last14.map((p) => p.price);
  const { slope } = ols(xs, ys);

  const last7 = history.slice(-7);
  const ma7 = last7.reduce((a, p) => a + p.price, 0) / last7.length;
  const meanX7 = last7.reduce((a, p) => a + (dayNumber(p.date) - x0), 0) / last7.length;
  const lastX = xs[xs.length - 1];
  const lastDate = history[history.length - 1].date;

  const forecast: PricePoint[] = [];
  for (let i = 1; i <= days; i++) {
    const date = new Date((dayNumber(lastDate) + i) * DAY_MS).toISOString().slice(0, 10);
    forecast.push({ date, price: round2(Math.max(0, ma7 + slope * (lastX + i - meanX7))) });
  }

  return {
    history,
    forecast,
    method: "moving-average + linear trend",
    slopePerDay: round2(slope),
    isDemo,
    disclaimer: FORECAST_DISCLAIMER,
  };
}
