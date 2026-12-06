import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const en = JSON.parse(fs.readFileSync(path.join(root, "src/locales/en.json"), "utf8"));
const bn = JSON.parse(fs.readFileSync(path.join(root, "src/locales/bn.json"), "utf8"));

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(e.name) ? [full] : [];
  });
}

test("English and Bangla dictionaries have identical keys", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(bn).sort());
});

test("no translation is empty and placeholders match between languages", () => {
  for (const key of Object.keys(en)) {
    assert.ok(en[key].trim() && bn[key].trim(), `empty translation: ${key}`);
    const ph = (s) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join(",");
    assert.equal(ph(en[key]), ph(bn[key]), `placeholder mismatch: ${key}`);
  }
});

test("every static t('...') key used in the code exists", () => {
  const used = new Set();
  for (const file of walk(path.join(root, "src"))) {
    for (const m of fs.readFileSync(file, "utf8").matchAll(/\bt\("([A-Za-z0-9_.]+)"/g)) used.add(m[1]);
  }
  const missing = [...used].filter((k) => !(k in en));
  assert.deepEqual(missing, []);
});

test("dynamic key families are fully translated", () => {
  const families = {
    "status.": ["CREATED", "PAYMENT_PENDING", "PAID", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "CANCELLED", "ACTIVE", "PENDING", "SUSPENDED", "ACCEPTED", "REJECTED", "OPEN", "RESERVED", "SOLD"],
    "category.": ["SEED", "FERTILIZER", "PESTICIDE", "FEED", "TOOL"],
    "confidence.": ["low", "medium", "high"],
    "driver.mark.": ["PICKED_UP", "IN_TRANSIT", "DELIVERED"],
    "pending.req.": ["AGENT", "VENDOR", "DRIVER"],
    "admin.tab.": ["users", "orders", "products", "stats"],
  };
  for (const [prefix, names] of Object.entries(families)) for (const n of names) assert.ok(`${prefix}${n}` in en, `${prefix}${n}`);
  for (const kind of ["success", "fail", "cancel"]) {
    assert.ok(`payment.${kind}.title` in en && `payment.${kind}.text` in en);
  }
});
