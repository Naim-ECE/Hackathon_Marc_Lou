# Datasets and Data Sources

Researched 30 Nov 2026. Check each dataset's licence on its page before redistributing. Large files are NOT committed to the repo.

## Already included in this repo (`server/data/`)

| File | What it is | Origin |
|---|---|---|
| `geo/bd-divisions.json` (8), `geo/bd-districts.json` (64), `geo/bd-upazilas.json` (494) | Bilingual (English + Bangla) admin hierarchy, with lat/long for divisions and districts. Validated: all coordinates inside Bangladesh, no orphan upazilas. | [ifahimreza/bangladesh-geojson](https://github.com/ifahimreza/bangladesh-geojson), admin reference data under MIT |
| `seed/crops.json` | 19 crops with English and Bangla names, tied to the price and disease datasets below | Curated for this project |
| `seed/disease-knowledge.json` | Grounding text for AI diagnosis: 3 rice classes + healthy, 7 mango classes + healthy | Generated from general plant-pathology knowledge, flagged `NEEDS_AGRI_OFFICER_REVIEW`. Have a DAE officer or agronomist review before real use |
| `seed/prices.demo.csv` | 4,340 rows: 14 crops x 10 districts x 31 days | **SYNTHETIC DEMO DATA. Not real prices.** Every row has `source=DEMO_SYNTHETIC` |
| `seed/products.demo.json` | 14 generic agri-input items (no brands) | Demo only |
| `seed/commodity-aliases.json` | Maps source commodity names to crop slugs for the price importer | Curated |

## Real price data (download yourself, then import)

| Dataset | Coverage | Use | Link |
|---|---|---|---|
| WFP Food Prices for Bangladesh (HDX) | Retail prices by market, long history | Best first import. Search "Bangladesh - Food Prices" on HDX | https://data.humdata.org |
| World Bank Real Time Prices, Bangladesh | Monthly price estimates, 76 markets, 2007 to Apr 2026 (file `BGD_RTFP_mkt_2007_2026-03-24.csv`) | Trends and forecasting. May require a free World Bank account | https://microdata.worldbank.org/index.php/catalog/6164 |
| AgriPriceBD (Mendeley) | Daily retail prices, 5 commodities (garlic, chickpea, green chilli, cucumber, sweet pumpkin), 5 years | Daily granularity demo | https://data.mendeley.com/datasets/bkmxnrn3hn |
| Food Commodity Price OHLC (Mendeley) | 76 markets, 8 divisions, prices plus weather indicators | Forecasting experiments | https://data.mendeley.com/datasets/dd58ks2p5y |
| Wheat flour retail prices 2007 to 2025 (Mendeley) | Monthly, national to market level | Optional | https://data.mendeley.com/datasets/5m4d33mxrs |
| DAM daily price report | Official daily prices | Manual reference only. A 2023 report said DAM's historical database went missing from its website, so do not depend on it | http://dam.gov.bd/market_daily_price_report |

Put downloaded CSVs in `server/data/raw/` (gitignored).

## Crop disease image datasets (for AI evaluation only)

The app uses Gemini with the knowledge base above (no model training on Render free). Images are used to **test accuracy** with `npm run eval:diagnose`.

| Crop | Dataset | Classes | Link |
|---|---|---|---|
| Rice | RiceLeafBD (1,555 images: Healthy, Bacterial Leaf Blight, Brown Spot, Tungro) | 4 | https://data.mendeley.com/datasets/kx9rx8p2mz |
| Rice | RiceLeafBD field-collected, newer version | 5 | https://data.mendeley.com/datasets/sjkptpgv79 |
| Mango | Mango Leaf Disease Dataset (Anthracnose, Bacterial Canker, Cutting Weevil, Die Back, Gall Midge, Powdery Mildew, Sooty Mould, Healthy) | 8 | https://data.mendeley.com/datasets/7ghdbftp54 |
| Mango | MLD-BD (Rajshahi, Chapainawabganj, Mymensingh) | 5 | https://data.mendeley.com/datasets/rjr2jvhdfy |
| Mango, lychee, jackfruit | Chittagong Hill Tracts leaf dataset, 15,062 images | 39 | https://data.mendeley.com/datasets/94srbmydkw |
| Potato | Potato Leaf Disease Dataset | n/a | https://data.mendeley.com/datasets/d5b3fzpw3g |
| Tomato, papaya, zucchini, bottle gourd | Agri-Vision4 | n/a | https://data.mendeley.com/datasets/8t6k37ztxc |

Use rice and mango first: the knowledge base matches their class names. To add potato or tomato, extend `disease-knowledge.json` with the same schema.

## Other free sources

| Need | Source | Note |
|---|---|---|
| Maps | OpenStreetMap tiles via Leaflet | Attribution required |
| Weather (optional) | Open-Meteo forecast API | No key needed. Check its current terms for non-commercial use |
| Market locations | `bd-bazars.geojson` in the ifahimreza repo | OSM-derived, ODbL, attribution and share-alike apply |

## Where things go

```
server/data/
  geo/            committed
  seed/           committed
  raw/            gitignored: real price CSVs
  ai-eval/        gitignored: <crop-slug>/<disease-key>/*.jpg
```

Data lives under `server/` on purpose: Render's `rootDir: server` can then read it at runtime.
