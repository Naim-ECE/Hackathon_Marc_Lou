import axios from "axios";
import { logger } from "../lib/logger";

export interface WeatherDay {
  date: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  precipitationMm: number | null;
  windMaxKmh: number | null;
}

interface OpenMeteoResponse {
  daily?: {
    time?: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    precipitation_sum?: (number | null)[];
    wind_speed_10m_max?: (number | null)[];
  };
}

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; days: WeatherDay[] }>();

/** Returns null on any failure; the route turns that into a friendly fallback. */
export async function getWeather(lat: number, lng: number): Promise<WeatherDay[] | null> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.days;

  try {
    const res = await axios.get<OpenMeteoResponse>("https://api.open-meteo.com/v1/forecast", {
      params: {
        latitude: Number(key.split(",")[0]),
        longitude: Number(key.split(",")[1]),
        daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max",
        timezone: "Asia/Dhaka",
        forecast_days: 3,
      },
      timeout: 5000,
    });
    const d = res.data.daily;
    if (!d?.time) return null;
    const days: WeatherDay[] = d.time.slice(0, 3).map((date, i) => ({
      date,
      tempMaxC: d.temperature_2m_max?.[i] ?? null,
      tempMinC: d.temperature_2m_min?.[i] ?? null,
      precipitationMm: d.precipitation_sum?.[i] ?? null,
      windMaxKmh: d.wind_speed_10m_max?.[i] ?? null,
    }));
    cache.set(key, { at: Date.now(), days });
    return days;
  } catch (err) {
    logger.warn("Weather lookup failed", err instanceof Error ? err.message : err);
    return hit?.days ?? null;
  }
}
