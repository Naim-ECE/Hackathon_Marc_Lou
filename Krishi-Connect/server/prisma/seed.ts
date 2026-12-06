import "dotenv/config";
import fs from "fs";
import { Prisma, PrismaClient, type ProductCategory } from "@prisma/client";
import { dataFile } from "../src/lib/dataPaths";
import { getDistricts, getDivisions, getUpazilas } from "../src/services/geo.service";

const prisma = new PrismaClient();

interface CropJson {
  slug: string;
  nameEn: string;
  nameBn: string;
  category: string;
}
interface DiseaseJson {
  cropSlug: string;
  key: string;
  nameEn: string;
  nameBn: string;
  cause: string;
  symptoms: string[];
  managementSteps: string[];
  datasetSource: string;
  reviewStatus: string;
  safetyNote: string;
}
interface ProductJson {
  name: string;
  category: string;
  unit: string;
  note?: string;
}

const readJson = <T>(...parts: string[]): T => JSON.parse(fs.readFileSync(dataFile(...parts), "utf8")) as T;

const PRICE_RANGE: Record<ProductCategory, [number, number]> = {
  SEED: [60, 1200],
  FERTILIZER: [20, 1800],
  PESTICIDE: [150, 2500],
  FEED: [40, 3500],
  TOOL: [200, 4500],
};
const CATEGORIES = new Set<string>(Object.keys(PRICE_RANGE));

const randInt = (min: number, max: number): number => Math.floor(Math.random() * (max - min + 1)) + min;

async function main(): Promise<void> {
  const counts: Record<string, number> = {};

  // 1. Geography (stable ids from the supplied files)
  const divisions = getDivisions();
  for (const d of divisions) {
    await prisma.division.upsert({
      where: { id: d.id },
      update: { name: d.name, bnName: d.bnName, lat: d.lat, lng: d.lng },
      create: d,
    });
  }
  const districts = getDistricts();
  for (const d of districts) {
    await prisma.district.upsert({
      where: { id: d.id },
      update: { divisionId: d.divisionId, name: d.name, bnName: d.bnName, lat: d.lat, lng: d.lng },
      create: d,
    });
  }
  const upazilas = getUpazilas();
  const upazilaResult = await prisma.upazila.createMany({ data: upazilas, skipDuplicates: true });
  counts.divisions = divisions.length;
  counts.districts = districts.length;
  counts.upazilasInserted = upazilaResult.count;

  // 2. Crops
  const crops = readJson<CropJson[]>("seed", "crops.json");
  for (const c of crops) {
    await prisma.crop.upsert({
      where: { slug: c.slug },
      update: { nameEn: c.nameEn, nameBn: c.nameBn, category: c.category },
      create: c,
    });
  }
  counts.crops = crops.length;

  // 3. Disease knowledge
  const diseases = readJson<DiseaseJson[]>("seed", "disease-knowledge.json");
  for (const d of diseases) {
    await prisma.diseaseKnowledge.upsert({
      where: { cropSlug_key: { cropSlug: d.cropSlug, key: d.key } },
      update: { ...d },
      create: { ...d },
    });
  }
  counts.diseaseKnowledge = diseases.length;

  // 4. Demo users (firebaseUid starts with demo_, so they can never authenticate)
  const vendor = await prisma.user.upsert({
    where: { firebaseUid: "demo_vendor" },
    update: {},
    create: { firebaseUid: "demo_vendor", email: "demo-vendor@krishi-connect.invalid", name: "Demo Vendor", role: "VENDOR", status: "ACTIVE" },
  });
  await prisma.user.upsert({
    where: { firebaseUid: "demo_agent" },
    update: {},
    create: { firebaseUid: "demo_agent", email: "demo-agent@krishi-connect.invalid", name: "Demo Agent", role: "AGENT", status: "ACTIVE" },
  });
  counts.demoUsers = 2;

  // 5. Prices CSV (hand-parsed, no quoted fields)
  const csvLines = fs
    .readFileSync(dataFile("seed", "prices.demo.csv"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
  const header = csvLines[0].split(",").map((h) => h.trim());
  const col = (name: string): number => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`prices.demo.csv is missing the "${name}" column. Headers found: ${header.join(", ")}`);
    return i;
  };
  const iDate = col("date");
  const iCrop = col("crop_slug");
  const iDistrict = col("district");
  const iPrice = col("price_per_kg");

  const districtByName = new Map(districts.map((d) => [d.name, d]));
  const cropRows = await prisma.crop.findMany();
  const cropIdBySlug = new Map(cropRows.map((c) => [c.slug, c.id]));
  const csvDistrictNames = new Set<string>();

  const priceData: Prisma.MarketPriceCreateManyInput[] = [];
  let skippedPrices = 0;
  // Shift the demo series so its newest day is today (UTC). Old demo rows are replaced below,
  // so re-running the seed never duplicates data and the forecast window always has data.
  const dayMs = 86_400_000;
  const parsedDates = csvLines.slice(1).map((l) => Date.parse(`${l.split(",")[iDate]?.trim()}T00:00:00Z`)).filter((n) => Number.isFinite(n));
  const newest = parsedDates.length ? Math.max(...parsedDates) : Date.now();
  const todayUtc = Math.floor(Date.now() / dayMs) * dayMs;
  const shiftMs = todayUtc - newest;
  for (const line of csvLines.slice(1)) {
    const cells = line.split(",").map((c) => c.trim());
    const cropId = cropIdBySlug.get(cells[iCrop]);
    const district = districtByName.get(cells[iDistrict]);
    const price = Number.parseFloat(cells[iPrice]);
    const parsed = Date.parse(`${cells[iDate]}T00:00:00Z`);
    const recordedAt = new Date(parsed + shiftMs);
    if (!cropId || !district || !Number.isFinite(price) || price <= 0 || Number.isNaN(recordedAt.getTime())) {
      skippedPrices++;
      continue;
    }
    csvDistrictNames.add(district.name);
    priceData.push({ cropId, district: district.name, districtId: district.id, pricePerKg: price, source: "DEMO_SYNTHETIC", isDemo: true, recordedAt });
  }

  // 6. Demo products: remade on every run so the script stays idempotent
  const productDefs = readJson<ProductJson[]>("seed", "products.demo.json").filter((p) => CATEGORIES.has(p.category));
  const demoDistricts = [...csvDistrictNames].map((n) => districtByName.get(n)).filter((d): d is NonNullable<typeof d> => Boolean(d));
  if (demoDistricts.length === 0) throw new Error("No demo districts could be derived from prices.demo.csv");

  await prisma.vendorProfile.upsert({
    where: { userId: vendor.id },
    update: {},
    create: {
      userId: vendor.id,
      shopName: "Demo Krishi Bhandar",
      district: demoDistricts[0].name,
      districtId: demoDistricts[0].id,
      upazila: "",
      address: "Demo address (synthetic data)",
      lat: demoDistricts[0].lat,
      lng: demoDistricts[0].lng,
    },
  });
  await prisma.product.deleteMany({ where: { vendorId: vendor.id, isDemo: true } });
  const productData: Prisma.ProductCreateManyInput[] = productDefs.map((p) => {
    const category = p.category as ProductCategory;
    const [min, max] = PRICE_RANGE[category];
    const district = demoDistricts[randInt(0, demoDistricts.length - 1)];
    return {
      vendorId: vendor.id,
      name: p.name,
      category,
      unit: p.unit,
      price: randInt(min, max),
      stock: randInt(10, 200),
      imageUrls: [],
      verified: false,
      isDemo: true,
      lat: district.lat,
      lng: district.lng,
      district: district.name,
      districtId: district.id,
    };
  });
  await prisma.product.createMany({ data: productData });
  counts.demoProducts = productData.length;

  // 7. Demo prices in batches of 1000 (previous synthetic rows are replaced, real rows are never touched)
  await prisma.marketPrice.deleteMany({ where: { source: "DEMO_SYNTHETIC", isDemo: true } });
  let insertedPrices = 0;
  for (let i = 0; i < priceData.length; i += 1000) {
    const res = await prisma.marketPrice.createMany({ data: priceData.slice(i, i + 1000), skipDuplicates: true });
    insertedPrices += res.count;
  }
  counts.demoPricesRowsInFile = priceData.length;
  counts.demoPricesInsertedThisRun = insertedPrices;
  counts.demoPricesSkippedInvalid = skippedPrices;

  console.log("Seed complete:");
  console.table(counts);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
