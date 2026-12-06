import "dotenv/config";
import fs from "fs";
import path from "path";
import { Prisma, PrismaClient } from "@prisma/client";
import { dataFile } from "../src/lib/dataPaths";

const prisma = new PrismaClient();

/* ---------- args ---------- */

function parseArgs(argv: string[]): { file?: string; format?: string; dryRun: boolean } {
  const out: { file?: string; format?: string; dryRun: boolean } = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file") out.file = argv[++i];
    else if (argv[i] === "--format") out.format = argv[++i];
    else if (argv[i] === "--dry-run") out.dryRun = true;
  }
  return out;
}

/* ---------- RFC 4180-ish CSV parser (quoted fields, embedded commas, CRLF) ---------- */

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** Returns the divisor that converts the quoted unit into KG, or null if unsupported. */
function unitDivisor(unitRaw: string): number | null {
  const unit = unitRaw.trim().toLowerCase().replace(/\s+/g, " ");
  if (unit === "kg") return 1;
  const kg = /^(\d+(?:\.\d+)?) ?kg$/.exec(unit);
  if (kg) return Number(kg[1]);
  if (unit === "quintal" || unit === "qtl") return 100;
  if (unit === "ton" || unit === "tonne" || unit === "mt") return 1000;
  return null;
}

function bump(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}
const top20 = (map: Map<string, number>): [string, number][] => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file || !args.format || !["wfp-hdx", "custom"].includes(args.format)) {
    console.log("Usage: npm run import:prices -- --file <path> --format <wfp-hdx|custom> [--dry-run]");
    return;
  }
  if (!fs.existsSync(args.file)) {
    console.log(`File not found: ${args.file}`);
    return;
  }

  const rows = parseCsv(fs.readFileSync(args.file, "utf8"));
  if (rows.length === 0) {
    console.log("The CSV file is empty.");
    return;
  }
  const headers = rows[0].map((h) => h.trim());
  const idx = (name: string): number => headers.findIndex((h) => h.toLowerCase() === name.toLowerCase());

  // Column resolution: never guess.
  let cDate: number, cMarket: number, cCommodity: number, cPrice: number, cUnit: number;
  let cDistrictPrimary: number, cDistrictFallback = -1, cPriceType = -1, cCurrency = -1;
  let source: string;
  let customHasUnit = true;

  if (args.format === "wfp-hdx") {
    const needed = ["date", "admin1", "admin2", "market", "commodity", "unit", "pricetype", "currency", "price"];
    const missing = needed.filter((n) => idx(n) < 0);
    if (missing.length) {
      console.log(`Missing expected WFP/HDX columns: ${missing.join(", ")}\nActual CSV headers: ${headers.join(", ")}`);
      return;
    }
    cDate = idx("date");
    cDistrictPrimary = idx("admin2");
    cDistrictFallback = idx("admin1");
    cMarket = idx("market");
    cCommodity = idx("commodity");
    cUnit = idx("unit");
    cPriceType = idx("pricetype");
    cCurrency = idx("currency");
    cPrice = idx("price");
    source = "WFP_HDX";
  } else {
    const mappingPath = dataFile("raw", "mapping.json");
    if (!fs.existsSync(mappingPath)) {
      console.log(`Mapping file not found: ${mappingPath}\nActual CSV headers: ${headers.join(", ")}\nCreate it as {"date":"...","district":"...","market":"...","commodity":"...","price":"...","unit":"..."} using these header names.`);
      return;
    }
    const mapping = JSON.parse(fs.readFileSync(mappingPath, "utf8")) as Record<string, string | undefined>;
    const required = ["date", "district", "market", "commodity", "price"];
    const bad = required.filter((k) => !mapping[k] || idx(mapping[k] as string) < 0);
    if (mapping.unit && idx(mapping.unit) < 0) bad.push("unit");
    if (bad.length) {
      console.log(`mapping.json refers to headers that are missing or not set: ${bad.join(", ")}\nActual CSV headers: ${headers.join(", ")}`);
      return;
    }
    cDate = idx(mapping.date as string);
    cDistrictPrimary = idx(mapping.district as string);
    cMarket = idx(mapping.market as string);
    cCommodity = idx(mapping.commodity as string);
    cPrice = idx(mapping.price as string);
    customHasUnit = Boolean(mapping.unit);
    cUnit = customHasUnit ? idx(mapping.unit as string) : -1;
    source = `CUSTOM:${path.basename(args.file)}`;
    if (!customHasUnit) console.log("Note: mapping.json has no unit column, so prices are taken as already per kg.");
  }
  void cMarket;

  // Lookups
  const aliases = JSON.parse(fs.readFileSync(dataFile("seed", "commodity-aliases.json"), "utf8")) as Record<string, string[] | string>;
  const aliasEntries = Object.entries(aliases).filter(([k, v]) => !k.startsWith("_") && Array.isArray(v)) as [string, string[]][];
  const crops = await prisma.crop.findMany();
  const cropIdBySlug = new Map(crops.map((c) => [c.slug, c.id]));
  const districts = await prisma.district.findMany();
  const districtByLower = new Map(districts.map((d) => [d.name.toLowerCase(), d]));

  const skipped = new Map<string, number>();
  const unmatchedCommodities = new Map<string, number>();
  const unmatchedDistricts = new Map<string, number>();
  const agg = new Map<string, { cropId: string; district: string; districtId: number; recordedAt: Date; sum: number; n: number }>();
  let read = 0;
  let accepted = 0;

  for (const cells of rows.slice(1)) {
    if ((cells[0] ?? "").trim().startsWith("#")) continue; // HXL tag row
    read++;
    if (args.format === "wfp-hdx") {
      if (!(cells[cPriceType] ?? "").toLowerCase().includes("retail")) {
        bump(skipped, "not retail");
        continue;
      }
      if ((cells[cCurrency] ?? "").trim().toUpperCase() !== "BDT") {
        bump(skipped, "currency not BDT");
        continue;
      }
    }
    const price = Number.parseFloat((cells[cPrice] ?? "").trim());
    if (!Number.isFinite(price) || price <= 0) {
      bump(skipped, "invalid price");
      continue;
    }
    const date = new Date(`${(cells[cDate] ?? "").trim().slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) {
      bump(skipped, "invalid date");
      continue;
    }
    const divisor = customHasUnit ? unitDivisor(cells[cUnit] ?? "") : 1;
    if (divisor === null || divisor <= 0) {
      bump(skipped, `unsupported unit "${(cells[cUnit] ?? "").trim()}"`);
      continue;
    }
    const commodity = (cells[cCommodity] ?? "").trim();
    const lower = commodity.toLowerCase();
    const slug = aliasEntries.find(([, subs]) => subs.some((s) => lower.includes(s.toLowerCase())))?.[0];
    const cropId = slug ? cropIdBySlug.get(slug) : undefined;
    if (!slug || !cropId) {
      bump(unmatchedCommodities, commodity || "(empty)");
      bump(skipped, "commodity not mapped");
      continue;
    }
    const names = [cells[cDistrictPrimary], cDistrictFallback >= 0 ? cells[cDistrictFallback] : undefined];
    let district: (typeof districts)[number] | undefined;
    for (const n of names) {
      if (n && districtByLower.has(n.trim().toLowerCase())) {
        district = districtByLower.get(n.trim().toLowerCase());
        break;
      }
    }
    if (!district) {
      bump(unmatchedDistricts, names.filter(Boolean).join(" / ") || "(empty)");
      bump(skipped, "district not matched");
      continue;
    }
    accepted++;
    const key = `${cropId}|${district.name}|${date.toISOString()}`;
    const slot = agg.get(key) ?? { cropId, district: district.name, districtId: district.id, recordedAt: date, sum: 0, n: 0 };
    slot.sum += price / divisor;
    slot.n += 1;
    agg.set(key, slot);
  }

  // Several markets in one district/day collapse into one averaged row (unique key is crop+district+date+source).
  const data: Prisma.MarketPriceCreateManyInput[] = [...agg.values()].map((s) => ({
    cropId: s.cropId,
    district: s.district,
    districtId: s.districtId,
    pricePerKg: Math.round((s.sum / s.n) * 100) / 100,
    source,
    isDemo: false,
    recordedAt: s.recordedAt,
  }));

  let inserted = 0;
  if (!args.dryRun) {
    for (let i = 0; i < data.length; i += 1000) {
      const res = await prisma.marketPrice.createMany({ data: data.slice(i, i + 1000), skipDuplicates: true });
      inserted += res.count;
    }
  }

  console.log(`\nFormat: ${args.format}   Source tag: ${source}   ${args.dryRun ? "(DRY RUN, nothing written)" : ""}`);
  console.log(`Rows read: ${read}`);
  console.log(`Rows accepted: ${accepted}  ->  ${data.length} price rows after averaging markets per district/day`);
  console.log(`Rows imported: ${args.dryRun ? 0 : inserted}`);
  console.log("Skipped by reason:");
  console.table(Object.fromEntries(skipped));
  console.log("Top 20 unmatched commodities (add substrings to commodity-aliases.json):");
  console.table(top20(unmatchedCommodities).map(([name, count]) => ({ name, count })));
  console.log("Top 20 unmatched districts (spelling must equal bd-districts.json exactly):");
  console.table(top20(unmatchedDistricts).map(([name, count]) => ({ name, count })));
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
