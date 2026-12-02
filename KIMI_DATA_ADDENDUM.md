# ADDENDUM TO MASTER PROMPT: DATA LAYER

Append this to the master prompt. Where it conflicts with the master prompt, THIS ADDENDUM WINS. Same rules apply: complete files, no placeholders, no questions, same phased protocol.

## A. DATA FILES ALREADY EXIST (do not generate or invent them)

I will copy this folder into the repo as-is. Your code must read from it, exactly as named:

```
server/data/geo/bd-divisions.json     shape: { "divisions": [ { id, name, bn_name, lat, long } ] }      (ids are strings)
server/data/geo/bd-districts.json     shape: { "districts": [ { id, division_id, name, bn_name, lat, long } ] }
server/data/geo/bd-upazilas.json      shape: { "upazilas":  [ { id, district_id, name, bn_name } ] }
server/data/seed/crops.json           [ { slug, nameEn, nameBn, category } ]
server/data/seed/disease-knowledge.json [ { cropSlug, key, nameEn, nameBn, cause, symptoms[], managementSteps[], datasetSource, reviewStatus, safetyNote } ]
server/data/seed/prices.demo.csv      header: date,crop_slug,district,price_per_kg,currency,unit,source
server/data/seed/products.demo.json   [ { name, category, unit, note } ]
server/data/seed/commodity-aliases.json  { "<crop-slug>": ["substring", ...], "_note": "..." }
server/data/raw/                      gitignored, user drops real CSVs here
server/data/ai-eval/                  gitignored, user drops test images here
```

Resolve paths with `path.resolve(__dirname, ...)` relative to the compiled file, and make it work both under `tsx` (dev) and `node dist` (prod). Add a `copy-data` step to the server `build` script so `data/` is available next to `dist/` if needed. Never download data at build or start time.

## B. PRISMA ADDITIONS

Add models: `Division(id Int @id, name, bnName, lat Float, lng Float)`, `District(id Int @id, divisionId Int, name, bnName, lat Float, lng Float)`, `Upazila(id Int @id, districtId Int, name, bnName)`, `DiseaseKnowledge(id, cropSlug, key, nameEn, nameBn, cause, symptoms String[], managementSteps String[], datasetSource, reviewStatus, safetyNote; @@unique([cropSlug, key]))`.
Parse the string ids and coordinates from the JSON into Int/Float.
Add `slug String @unique` to `Crop`. Add `isDemo Boolean @default(false)` to `MarketPrice`, `Product`, `Listing`. Add optional `districtId Int?` to `MarketPrice`, `Product`, `Listing`. Keep the `district` string column and store the district `name` exactly as spelled in `bd-districts.json` (for example "Sirajgonj", "Nawabganj", "Chattogram", "Cumilla"). Do not normalise spellings.

## C. SEED SCRIPT (`server/prisma/seed.ts`, run by `npm run seed`)

Idempotent (upsert everywhere). Order: divisions, districts, upazilas, crops (by slug), disease knowledge (by cropSlug+key), demo users, demo products, demo prices.
- Demo users: create 1 VENDOR and 1 AGENT with `firebaseUid` starting `demo_`, status ACTIVE. Auth middleware must REJECT any token-based login mapping to a `demo_` uid (they exist only to own demo rows).
- Demo products: from `products.demo.json`, assign to the demo vendor, random price within a sensible BDT range per category, stock 10 to 200, a random district from the 10 districts used in the price CSV, lat/lng from that district, `isDemo=true`.
- Demo prices: stream-parse `prices.demo.csv` (no new CSV library; hand-parse is fine, no quoted fields exist), map `crop_slug` to cropId, `district` to districtId, insert with `createMany({ skipDuplicates: true })` in batches of 1000, `isDemo=true`, `source="DEMO_SYNTHETIC"`. Add a unique index on `(cropId, district, recordedAt, source)` so re-runs do not duplicate.
- Print a summary of counts at the end.

## D. REAL PRICE IMPORTER (`server/scripts/import-prices.ts`, `npm run import:prices -- --file <path> --format <fmt> [--dry-run]`)

Formats:
1. `wfp-hdx`: WFP/HDX standard columns `date, admin1, admin2, market, latitude, longitude, category, commodity, unit, priceflag, pricetype, currency, price, usdprice`. The second line of the file may be an HXL tag row starting with `#`: skip it. Use only rows with `pricetype` containing "Retail" (case-insensitive) and `currency` = BDT.
2. `custom`: reads a mapping file `server/data/raw/mapping.json` with `{ "date": "<header>", "district": "<header>", "market": "<header>", "commodity": "<header>", "price": "<header>", "unit": "<header>?" }`. If the mapping file is missing or a header is not found, PRINT the actual CSV headers and exit with a clear message. Never guess column names. (This is how the World Bank RTFP and Mendeley files are imported.)

Rules: normalise unit to price per kg (KG as is, 100 KG divide by 100, quintal divide by 100, ton divide by 1000; skip and count any other unit). Map commodity to crop slug using `commodity-aliases.json` substring match, case-insensitive, first match wins. Map district by case-insensitive exact name against `District`; try admin2 then admin1; unmatched rows are skipped and counted. Report at the end: rows read, imported, skipped by reason, unmatched commodity names (top 20), unmatched districts (top 20). `isDemo=false`, `source` = `"WFP_HDX"` or `"CUSTOM:<filename>"`. Batch inserts of 1000 with skipDuplicates. `--dry-run` writes nothing.

## E. NEW / CHANGED API ROUTES

- `GET /api/geo/divisions`, `GET /api/geo/districts?divisionId=`, `GET /api/geo/upazilas?districtId=` (public, cached in memory after first load, `Cache-Control: public, max-age=86400`).
- `GET /api/prices` response must include `isDemo` per row. Client shows a visible "DEMO DATA" badge whenever any returned row has `isDemo=true`.
- `GET /api/prices/forecast?cropId=&district=&days=7` (public): read the last 60 days of daily-averaged prices for that crop and district. Use a 7-day moving average plus ordinary least squares linear trend over the last 14 days, implemented in plain TypeScript (no ML library). Return `{ history[], forecast[], method: "moving-average + linear trend", disclaimer }`. If fewer than 14 days of data exist, return 422 with a clear message. The disclaimer must say it is a simple statistical estimate, not financial advice.
- `GET /api/weather?lat=&lng=` (optional, public, rate limited): server-side call to Open-Meteo forecast endpoint, no API key, in-memory cache 30 minutes keyed by lat/lng rounded to 2 decimals, 5 second timeout, friendly fallback on failure. Return only temperature, precipitation and wind for the next 3 days.
- `/api/location/nearby` must also accept `districtId` as an alternative filter.

## F. AI GROUNDING (update the AI service)

- `POST /api/ai/advisor`: if the request names a crop (optional `cropSlug`) and district, fetch the last 14 days of `MarketPrice` for it and include a compact table in the prompt. Tell the model to use ONLY those numbers for prices and to say when data is demo or missing. Never let the model invent prices.
- `POST /api/ai/diagnose` (body: `imageUrl`, `cropSlug`): load all `DiseaseKnowledge` rows for that `cropSlug`. If none exist, answer with general advice only and set `supportedCrop=false`. Otherwise include the rows as grounding and force this JSON output, validated with zod (one retry on parse failure, then a friendly error):
  `{ cropSlug, likelyConditionKey: string | "unknown", confidence: "low"|"medium"|"high", symptomsObserved: string[], recommendedSteps: string[], escalateToAgriOfficer: boolean, disclaimer: string }`.
  `likelyConditionKey` must be one of the knowledge-base keys for that crop or "unknown". Set `escalateToAgriOfficer=true` whenever confidence is "low" or the key is "unknown". Return the matched knowledge-base row's `nameBn`, `nameEn` and `safetyNote` in the response. Never output chemical doses.

## G. EVALUATION SCRIPT (`server/scripts/eval-diagnose.ts`, `npm run eval:diagnose`)

Walk `server/data/ai-eval/<cropSlug>/<key>/*.{jpg,jpeg,png}`. For each class take at most 5 images. Call the AI service directly with the image BYTES (not a Cloudinary URL), wait at least 5 seconds between calls (Gemini free-tier quota). Print a per-class table: images tested, correct, accuracy, and a confusion list of wrong predictions. Print overall accuracy. Skip silently if the folder is empty and say how to populate it. Exit code 0 always.

## H. CLIENT ADDITIONS

- Location pickers everywhere a district is needed: cascading Division, District, Upazila selects using the geo endpoints, with Bangla names when the UI language is `bn`.
- `/prices`: add a forecast chart for the selected crop and district using inline SVG (no chart library), with the disclaimer shown under it.
- `/advisor`: crop and district selectors feed `cropSlug` and district into the advisor call.
- Weather strip on the listing and order pages when lat/lng exist (optional, hide if the call fails).

## I. UPDATES TO ENV, README, AUDIT

- No new required env vars. Document `server/data/` layout in the README and link `docs/DATASETS.md`.
- Self-audit additions: every file in section A is read by some code path; the seed script runs twice without errors or duplicates; `import-prices.ts` never guesses columns; no data file is fetched over the network; `demo_` users cannot authenticate.
