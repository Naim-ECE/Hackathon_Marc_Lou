# Setup guide: from unzip to live site

Follow the parts in order. Everything is free-tier: Neon (database), Render (API), Vercel (website).

## 0. File structure

```
krishi-connect/
├─ README.md
├─ render.yaml                 Render blueprint (the API service)
├─ docker-compose.yml          optional: whole stack in Docker
├─ .env.docker.example         optional: only for docker-compose
├─ .gitignore
├─ .github/workflows/ci.yml    GitHub Actions: typecheck, tests, build, docker build
├─ docs/
│  ├─ SETUP_GUIDE.md           this file
│  ├─ ENV_SETUP.md             every environment variable
│  ├─ ARCHITECTURE.md
│  └─ DATASETS.md
├─ server/                     API + Socket.IO  (deployed to Render)
│  ├─ Dockerfile, .dockerignore
│  ├─ package.json, package-lock.json, tsconfig.json
│  ├─ .env.example             template (committed)
│  ├─ .env                     YOUR secrets (never committed)
│  ├─ prisma/
│  │  ├─ schema.prisma
│  │  ├─ seed.ts
│  │  └─ migrations/           created by YOU in step 5 (then committed)
│  ├─ data/
│  │  ├─ geo/                  bd-divisions / bd-districts / bd-upazilas .json
│  │  ├─ seed/                 crops, prices.demo.csv, products, disease KB, aliases
│  │  ├─ raw/                  your real price CSVs (gitignored)
│  │  └─ ai-eval/              AI test photos (gitignored)
│  ├─ scripts/                 start.cjs, import-prices.ts, eval-diagnose.ts
│  ├─ src/                     config, lib, middleware, routes, services, sockets
│  └─ test/                    automated tests
└─ client/                     website (deployed to Vercel)
   ├─ Dockerfile, .dockerignore
   ├─ package.json, package-lock.json, next.config.mjs, tailwind.config.ts, tsconfig.json
   ├─ .env.example             template (committed)
   ├─ .env.local               YOUR values (never committed)
   ├─ public/
   ├─ test/                    translation tests
   └─ src/
      ├─ app/                  pages (prices, products, listings, orders, advisor, dashboards, admin, payment...)
      ├─ components/           UI pieces (Navbar, Map, AiButton, GeoSelect...)
      ├─ lib/                  api, firebase, socket, i18n, auth-context
      └─ locales/              bn.json, en.json
```

The `server/data` folder is already filled (real geography, demo prices/products, disease guide). If you have your own files, overwrite them keeping the same names.

## 1. Install the tools
- **Node.js 22 LTS** (check: `node -v` shows v22.x) and **Git**.
- Optional: **Docker Desktop** (only for part 8).

## 2. Put the files in place and make a Git repo
```
unzip krishi-connect.zip
cd krishi-connect
git init
git add .
git commit -m "Initial commit"
```
`server/.env` and `client/.env.local` are ignored by git on purpose (they hold secrets). Check with `git status`: they must NOT appear.

## 3. Create the free accounts and collect keys
1. **Neon** (neon.tech): create a project. Open *Connect* and copy two strings: the **pooled** one (host contains `-pooler`) and the **direct** one. Both need `sslmode=require`. Append `&connect_timeout=15` to the pooled one.
2. **Firebase** (console.firebase.google.com): create a project, then
   - *Build → Authentication → Sign-in method*: enable **Google**.
   - *Project settings → General → Your apps → Add app → Web*: copy `apiKey`, `authDomain`, `projectId`, `appId`.
   - *Project settings → Service accounts → Generate new private key*: from the downloaded JSON you need `project_id`, `client_email`, `private_key`.
3. **Cloudinary** (cloudinary.com): copy cloud name, API key, API secret.
4. **Google AI Studio** (aistudio.google.com): create an API key; confirm the current model id (the default `gemini-3.5-flash-lite` may be renamed by Google).
5. **SSLCommerz sandbox**: do this later (part 11), it needs your live URL.

## 4. Fill the two env files
Open `server/.env` and `client/.env.local`; every value is `KEY=""` waiting for you. [ENV_SETUP.md](ENV_SETUP.md) explains each one. For local work:
- `server/.env`: `CLIENT_URLS="http://localhost:3000"`, the two Neon strings, the three Firebase values (keep `\n` inside the private key and wrap it in double quotes), Cloudinary, `GEMINI_API_KEY`, `ADMIN_EMAILS="you@gmail.com"` (the Google account you will log in with).
- `client/.env.local`: `NEXT_PUBLIC_API_URL="http://localhost:10000"`, `NEXT_PUBLIC_SOCKET_URL="http://localhost:10000"`, the four Firebase web values, `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`.

Leave `SERVER_PUBLIC_URL`, `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` empty for now (online payment stays disabled, Cash on Delivery works).

## 5. Install, create tables, load demo data
```
cd server
npm install
npx prisma migrate dev --name init     # creates server/prisma/migrations and the tables in Neon
npm run seed                            # geography, crops, demo products, 90 days of demo prices
cd ../client
npm install
```
Commit the migration: `git add server/prisma/migrations && git commit -m "Add migrations"`. If `migrate dev` complains about a shadow database, make sure `DIRECT_URL` is the *direct* (non-pooled) string.

The seed prints a table of counts. If `crops`, `demoProducts` and `demoPricesInsertedThisRun` are not above zero, stop and fix that first; empty tables are why pages look empty.

## 6. Run it locally and test it
Terminal 1: `cd server && npm run dev` (wait for "Krishi Connect server listening").
Terminal 2: `cd client && npm run dev`.

Checks, in this order:
1. http://localhost:10000/health shows `{"status":"ok"...}`.
2. http://localhost:10000/api/health/db shows `rows` with non-zero `crops`, `prices`, `products` (proves the DB connection and the seed).
3. http://localhost:3000/prices shows prices with a DEMO DATA badge. Pick a crop + district for the forecast chart.
4. Sign in with Google (the email in `ADMIN_EMAILS` becomes ADMIN). Open `/admin`.
5. Automated tests and type checks:
```
cd server && npm run typecheck && npm test
cd ../client && npm run typecheck && npm test
```
All must pass. They also run on GitHub for every push (`.github/workflows/ci.yml`).

Try the flows: request a role at `/pending-approval` (from a second Google account), approve it in `/admin`, create a vendor shop and a product, order it as a buyer with Cash on Delivery, assign a driver in `/admin`, mark the delivery as the driver.

## 7. Push to GitHub
Create an empty repository on github.com, then:
```
git remote add origin https://github.com/<you>/<repo>.git
git branch -M main
git push -u origin main
```

## 8. Optional: run everything in Docker locally
```
cp .env.docker.example .env        # fill the NEXT_PUBLIC_FIREBASE_* / CLOUDINARY values
docker compose up --build
docker compose --profile tools run --rm seed      # first run only
```
Web: http://localhost:3000, API: http://localhost:10000/health. This uses a local Postgres container, not Neon. The compose file reads the rest from `server/.env`.
Single images: `docker build -t krishi-server ./server` and `docker build -t krishi-client --build-arg NEXT_PUBLIC_API_URL=... ./client`.

## 9. Deploy the API on Render
1. render.com, sign in with GitHub, **New → Blueprint**, pick the repo. Render reads `render.yaml` and proposes the free `krishi-server` service (Singapore).
2. Fill every value it asks for: Neon strings, Firebase three, Cloudinary three, `GEMINI_API_KEY`, `ADMIN_EMAILS`. For the two link values use placeholders for now: `CLIENT_URLS = https://placeholder.example.com`, `SERVER_PUBLIC_URL = https://placeholder.example.com`. For `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD` enter `pending`.
3. Apply, wait for the build. Copy the service URL (`https://krishi-server-xxxx.onrender.com`).
4. Open `<render url>/health`, then `<render url>/api/health/db`. The first call after idle can take about a minute.

Why placeholders: in production the server refuses to start with empty required values.
Prefer Docker on Render? New → Web Service → Docker, root directory `server`; the same variables apply.

## 10. Deploy the website on Vercel
1. vercel.com, sign in with GitHub, **Add New → Project**, import the same repo.
2. **Root Directory = `client`**, framework Next.js, Node.js version 22.x (Settings → General).
3. Environment variables (all seven): `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL` = the Render URL (no trailing slash); the four `NEXT_PUBLIC_FIREBASE_*`; `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`.
4. Deploy. Copy the production URL (`https://something.vercel.app`).
These are baked in at build time: after changing any of them, redeploy.

## 11. Connect the two sides
1. Render → your service → Environment: set `CLIENT_URLS` = `https://something.vercel.app,http://localhost:3000` and `SERVER_PUBLIC_URL` = the Render URL. Save (it redeploys). Vercel *preview* URLs are not allowed, only the production domain.
2. Firebase → Authentication → Settings → **Authorized domains**: add `something.vercel.app` exactly.
3. SSLCommerz: create the sandbox account, put the real store id and password into Render, and set its IPN URL to `<render url>/api/payments/ipn`.
4. Open the Vercel site, sign in, and run through the flows from part 6.

## 12. Keep it awake and healthy
- Render free sleeps after ~15 minutes idle. Around your demo, add a free uptime monitor (for example UptimeRobot) pinging `<render url>/health` every 5 minutes.
- Vercel Hobby is for non-commercial use only. A real commercial launch needs Vercel Pro or another host (the client is portable).

## 13. If something shows an error
| You see | Cause | Fix |
|---|---|---|
| "NEXT_PUBLIC_API_URL is not set" | Vercel env missing at build | Add it, redeploy |
| "Cannot reach the server" | wrong API URL, server asleep, or CORS | open `<api>/health`; check `CLIENT_URLS` has the exact site origin; check the browser Network tab |
| "Server is waking up" banner | Render cold start | wait ~1 min, the client retries |
| Pages load but empty | seed not run on THAT database | run `npm run seed` locally with the same `DATABASE_URL` as Render; check `/api/health/db` rows |
| 500 / "table does not exist" | no migrations committed | run step 5 and push `prisma/migrations` (the server falls back to `db push` and logs a warning) |
| Google sign-in popup error | domain not authorised | add it in Firebase Authorized domains |
| Admin menu missing | email not in `ADMIN_EMAILS` at first login | add it, then delete that user row in Neon and sign in again |
| Image upload fails | Cloudinary values wrong | recheck the three values on Render |
| AI says "model unavailable" | Google renamed the model | set `GEMINI_MODEL` to the current id and redeploy |

## 14. Real prices
See [DATASETS.md](DATASETS.md) to import WFP/HDX data with `npm run import:prices`.
