"use client";

import { useEffect, useState } from "react";
import { apiFetch, type GeoDistrict, type GeoDivision, type GeoUpazila } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export interface GeoValue {
  divisionId?: number;
  districtId?: number;
  upazilaId?: number;
}
export interface GeoPicked {
  division?: GeoDivision;
  district?: GeoDistrict;
  upazila?: GeoUpazila;
}

// Geo data is static, so cache it for the lifetime of the page.
const cache = new Map<string, Promise<unknown>>();
function cached<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = apiFetch<{ data: T }>(path, { auth: false }).then((r) => r.data);
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export function useDistrictLookup(): (id?: number) => GeoDistrict | undefined {
  const [all, setAll] = useState<GeoDistrict[]>([]);
  useEffect(() => {
    void cached<GeoDistrict[]>("/geo/districts").then(setAll).catch(() => setAll([]));
  }, []);
  return (id) => all.find((d) => d.id === id);
}

interface Props {
  value: GeoValue;
  onChange: (value: GeoValue, picked: GeoPicked) => void;
  /** "district" stops at the district select (filters); "upazila" adds the third level. */
  level?: "district" | "upazila";
  required?: boolean;
}

export function GeoSelect({ value, onChange, level = "upazila", required = false }: Props) {
  const { t, name } = useI18n();
  const [divisions, setDivisions] = useState<GeoDivision[]>([]);
  const [districts, setDistricts] = useState<GeoDistrict[]>([]);
  const [upazilas, setUpazilas] = useState<GeoUpazila[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    cached<GeoDivision[]>("/geo/divisions").then(setDivisions).catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    if (value.divisionId === undefined) return setDistricts([]);
    cached<GeoDistrict[]>(`/geo/districts?divisionId=${value.divisionId}`).then(setDistricts).catch(() => setFailed(true));
  }, [value.divisionId]);
  useEffect(() => {
    if (level !== "upazila" || value.districtId === undefined) return setUpazilas([]);
    cached<GeoUpazila[]>(`/geo/upazilas?districtId=${value.districtId}`).then(setUpazilas).catch(() => setFailed(true));
  }, [value.districtId, level]);

  const toNum = (v: string): number | undefined => (v === "" ? undefined : Number(v));

  return (
    <div className={`grid gap-3 ${level === "upazila" ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
      {failed && <p className="col-span-full text-xs text-red-600">{t("geo.failed")}</p>}
      <div>
        <label className="label">{t("geo.division")}</label>
        <select
          className="input"
          required={required}
          value={value.divisionId ?? ""}
          onChange={(e) => {
            const id = toNum(e.target.value);
            onChange({ divisionId: id }, { division: divisions.find((d) => d.id === id) });
          }}
        >
          <option value="">{t("geo.select")}</option>
          {divisions.map((d) => (
            <option key={d.id} value={d.id}>
              {name(d)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">{t("geo.district")}</label>
        <select
          className="input"
          required={required}
          disabled={value.divisionId === undefined}
          value={value.districtId ?? ""}
          onChange={(e) => {
            const id = toNum(e.target.value);
            onChange({ divisionId: value.divisionId, districtId: id }, { district: districts.find((d) => d.id === id) });
          }}
        >
          <option value="">{t("geo.select")}</option>
          {districts.map((d) => (
            <option key={d.id} value={d.id}>
              {name(d)}
            </option>
          ))}
        </select>
      </div>
      {level === "upazila" && (
        <div>
          <label className="label">{t("geo.upazila")}</label>
          <select
            className="input"
            disabled={value.districtId === undefined}
            value={value.upazilaId ?? ""}
            onChange={(e) => {
              const id = toNum(e.target.value);
              onChange(
                { divisionId: value.divisionId, districtId: value.districtId, upazilaId: id },
                { district: districts.find((d) => d.id === value.districtId), upazila: upazilas.find((u) => u.id === id) },
              );
            }}
          >
            <option value="">{t("geo.select")}</option>
            {upazilas.map((u) => (
              <option key={u.id} value={u.id}>
                {name(u)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
