# Datasets (`server/data/`)

The server reads these files from disk; it never downloads data at build or start time.

| File | Source | Notes |
|---|---|---|
| `geo/bd-divisions.json`, `bd-districts.json`, `bd-upazilas.json` | Public GitHub dataset *nuhil/bangladesh-geocode* (8 divisions, 64 districts, 495 upazilas) | Converted to `{ divisions: [...] }` etc. District names are stored exactly as spelled here (e.g. `Cumilla`, `Chattogram`); never normalise them. |
| `seed/crops.json` | Authored | 12 common crops with Bangla names. |
| `seed/prices.demo.csv` | **Synthetic** (generated) | 12 crops x 10 districts x 90 days. Always marked `isDemo=true` and shown with a DEMO DATA badge. The seed script shifts the dates so the newest row is today, so forecasts always have data. |
| `seed/products.demo.json` | Authored | 24 demo input products. They cannot be ordered. |
| `seed/disease-knowledge.json` | Authored from general extension guidance | **DRAFT, not expert reviewed.** No chemical doses. Have an agronomist review it before real use. |
| `seed/commodity-aliases.json` | Authored | Substring rules that map WFP commodity names to crop slugs. |
| `raw/` | You | Drop real price CSVs here (gitignored). |
| `ai-eval/` | You | `ai-eval/<cropSlug>/<conditionKey>/*.jpg` test photos (gitignored). |

## Adding real price data (recommended before any real launch)
1. Download the CSV from the HDX dataset **"WFP Food Prices for Bangladesh"** (data.humdata.org) into `server/data/raw/`.
2. Dry run first: `cd server && npm run import:prices -- --file data/raw/<file>.csv --format wfp-hdx --dry-run`
3. Read the report (rows read/imported/skipped, top unmatched commodities and districts). Add missing substrings to `seed/commodity-aliases.json`.
4. Import for real (same command without `--dry-run`). Real rows have `isDemo=false`; the DEMO badge disappears when only real rows are shown.
5. For other CSV layouts use `--format custom` with `server/data/raw/mapping.json` = `{ "date": "...", "district": "...", "market": "...", "commodity": "...", "price": "...", "unit": "..." }` (header names). The importer prints the real headers and stops if anything is missing.

District names that do not exactly match `bd-districts.json` (for example WFP's older "Chittagong") are reported as unmatched rather than guessed.
