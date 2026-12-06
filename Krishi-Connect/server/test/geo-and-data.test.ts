import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { dataFile } from "../src/lib/dataPaths";
import { findDistrictByName, getDistricts, getDivisions, getUpazilas } from "../src/services/geo.service";

const read = <T>(...p: string[]): T => JSON.parse(fs.readFileSync(dataFile(...p), "utf8")) as T;

test("geo files parse to numbers with valid relations", () => {
  const divisions = getDivisions();
  const districts = getDistricts();
  const upazilas = getUpazilas();
  assert.equal(divisions.length, 8);
  assert.equal(districts.length, 64);
  assert.ok(upazilas.length > 400);
  const divIds = new Set(divisions.map((d) => d.id));
  const disIds = new Set(districts.map((d) => d.id));
  for (const d of districts) {
    assert.ok(divIds.has(d.divisionId), `district ${d.name} has unknown division`);
    assert.ok(Number.isFinite(d.lat) && Number.isFinite(d.lng), `district ${d.name} has bad coordinates`);
  }
  for (const u of upazilas) assert.ok(disIds.has(u.districtId), `upazila ${u.name} has unknown district`);
  assert.equal(new Set(districts.map((d) => d.name)).size, districts.length);
});

test("district lookup is case-insensitive but returns the stored spelling", () => {
  assert.equal(findDistrictByName("rajshahi")?.name, "Rajshahi");
  assert.equal(findDistrictByName("nowhere"), undefined);
});

test("seed files are internally consistent", () => {
  const crops = read<{ slug: string }[]>("seed", "crops.json");
  const slugs = new Set(crops.map((c) => c.slug));
  assert.equal(slugs.size, crops.length);

  const aliases = read<Record<string, string[] | string>>("seed", "commodity-aliases.json");
  for (const [slug, subs] of Object.entries(aliases)) {
    if (slug.startsWith("_")) continue;
    assert.ok(slugs.has(slug), `alias for unknown crop ${slug}`);
    assert.ok(Array.isArray(subs) && subs.length > 0);
  }

  const kb = read<{ cropSlug: string; key: string; managementSteps: string[]; safetyNote: string }[]>("seed", "disease-knowledge.json");
  const seen = new Set<string>();
  for (const k of kb) {
    assert.ok(slugs.has(k.cropSlug), `disease for unknown crop ${k.cropSlug}`);
    assert.ok(!seen.has(`${k.cropSlug}/${k.key}`), "duplicate disease key");
    seen.add(`${k.cropSlug}/${k.key}`);
    assert.ok(k.managementSteps.length > 0 && k.safetyNote.length > 0);
  }

  const categories = new Set(["SEED", "FERTILIZER", "PESTICIDE", "FEED", "TOOL"]);
  for (const p of read<{ category: string }[]>("seed", "products.demo.json")) assert.ok(categories.has(p.category));

  const lines = fs.readFileSync(dataFile("seed", "prices.demo.csv"), "utf8").trim().split(/\r?\n/);
  assert.equal(lines[0], "date,crop_slug,district,price_per_kg,currency,unit,source");
  for (const line of lines.slice(1, 400)) {
    const [date, slug, district, price] = line.split(",");
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(slugs.has(slug), `csv crop ${slug}`);
    assert.ok(findDistrictByName(district), `csv district ${district}`);
    assert.ok(Number(price) > 0);
  }
});
