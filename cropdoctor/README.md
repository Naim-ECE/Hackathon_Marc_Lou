# CropDoctor AI

Upload a photo of a sick plant, get an AI diagnosis. The free preview shows the problem, severity and confidence; the full treatment plan, causes and prevention steps unlock with one-time credit packs (Starter $19 / 20 credits, Pro $49 / 100 credits). Built for the Ship or Die $150K Hackathon (digital product, paid through Lemon Squeezy so TrustMRR can verify revenue).

**Read [docs/LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md) first.** It covers the contest rules, the originality check, payment setup and the exact order to launch in.

## How the money flow works
1. Visitor uploads a photo (no account needed) and gets a free preview.
2. To unlock the plan they sign in with an e-mail code, buy a pack (Lemon Squeezy checkout), and spend 1 credit per plan.
3. Lemon Squeezy calls `POST /api/webhooks/payment`. The HMAC signature of the raw body is verified; credits are derived from the purchased **variant id** (never from client data); `lsOrderId` is unique so retries cannot double-credit; refunds claw credits back (never below zero); test-mode orders are ignored unless `ACCEPT_TEST_ORDERS=true`.

## Stack
Next.js 15 (App Router) · React 19 · Tailwind 3.4 · Prisma 6 + Neon PostgreSQL · Google Gemini (`@google/genai`) · Lemon Squeezy · Brevo (login e-mails over HTTPS). One app, no separate API server.

## Structure
```
src/app/            pages: / (landing + uploader + pricing), /login, /account, /d/[id] (report), /success, legal pages
src/app/api/        auth/*, diagnose, diagnoses[/id][/unlock], checkout, webhooks/payment, me, health
src/components/     Uploader, ResultCard, PricingCards, Navbar, ShipOrDieTracker
src/lib/            env, db, session, gemini, lemonsqueezy, rate-limit, pricing, image, crypto, ...
prisma/schema.prisma
scripts/check-launch.ts   pre-launch safety check
test/               node:test suites (npm test)
Dockerfile
```

## Run locally
```
cp .env.example .env          # fill DATABASE_URL, DIRECT_URL, SESSION_SECRET, GEMINI_API_KEY (others optional locally)
npm install
npx prisma migrate dev --name init    # creates prisma/migrations (COMMIT it)
npm run dev                           # http://localhost:3000
npm run typecheck && npm test
```
Without `BREVO_API_KEY` the login code is printed in the terminal. Without Lemon Squeezy values the checkout button reports "not available".

## Deploy
- **Vercel:** import the repo, framework Next.js, Node 22, add the env vars. Note: Vercel's Hobby plan is for non-commercial use only, so a paid product should use Vercel Pro or another host.
- **Docker (Render, Fly.io, Railway...):** `docker build -t cropdoctor .` then run with `--env-file .env`. The container applies migrations on start.
- After deploying run `npm run check:launch -- --live` with the production values in `.env`.

## Honest limits
The Lemon Squeezy checkout and webhook code follows their documented API but was not run against their live service from this build environment. Verify it end to end in **test mode** (see the checklist) before going live.
