import fs from "fs";
import { dataFile } from "../lib/dataPaths";

export interface GeoDivision {
  id: number;
  name: string;
  bnName: string;
  lat: number;
  lng: number;
}
export interface GeoDistrict extends GeoDivision {
  divisionId: number;
}
export interface GeoUpazila {
  id: number;
  districtId: number;
  name: string;
  bnName: string;
}

interface RawRow {
  [key: string]: string | number | undefined;
}

function readRows(file: string, key: string): RawRow[] {
  const parsed = JSON.parse(fs.readFileSync(dataFile("geo", file), "utf8")) as Record<string, RawRow[]>;
  const rows = parsed[key];
  if (!Array.isArray(rows)) throw new Error(`geo/${file}: expected an array under "${key}"`);
  return rows;
}

const int = (v: unknown): number => Number.parseInt(String(v), 10);
const float = (v: unknown): number => Number.parseFloat(String(v));

let divisions: GeoDivision[] | null = null;
let districts: GeoDistrict[] | null = null;
let upazilas: GeoUpazila[] | null = null;

export function getDivisions(): GeoDivision[] {
  divisions ??= readRows("bd-divisions.json", "divisions").map((r) => ({
    id: int(r.id),
    name: String(r.name),
    bnName: String(r.bn_name),
    lat: float(r.lat),
    lng: float(r.long),
  }));
  return divisions;
}

export function getDistricts(divisionId?: number): GeoDistrict[] {
  districts ??= readRows("bd-districts.json", "districts").map((r) => ({
    id: int(r.id),
    divisionId: int(r.division_id),
    name: String(r.name),
    bnName: String(r.bn_name),
    lat: float(r.lat),
    lng: float(r.long),
  }));
  return divisionId === undefined ? districts : districts.filter((d) => d.divisionId === divisionId);
}

export function getUpazilas(districtId?: number): GeoUpazila[] {
  upazilas ??= readRows("bd-upazilas.json", "upazilas").map((r) => ({
    id: int(r.id),
    districtId: int(r.district_id),
    name: String(r.name),
    bnName: String(r.bn_name),
  }));
  return districtId === undefined ? upazilas : upazilas.filter((u) => u.districtId === districtId);
}

export function findDistrictById(id: number): GeoDistrict | undefined {
  return getDistricts().find((d) => d.id === id);
}

export function findDistrictByName(name: string): GeoDistrict | undefined {
  const wanted = name.trim().toLowerCase();
  return getDistricts().find((d) => d.name.toLowerCase() === wanted);
}

export function findUpazilaById(id: number): GeoUpazila | undefined {
  return getUpazilas().find((u) => u.id === id);
}
