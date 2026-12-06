# Architecture

```
Browser (Next.js 15, Vercel)
   │  HTTPS JSON (Bearer Firebase ID token)         WebSocket (Socket.IO, token in handshake)
   ▼                                                  ▼
Express 4 API + Socket.IO  (Render free web service, Node 22)
   │            │              │                │
   │            │              │                └─ Gemini (@google/genai)  - advisor + photo check
   │            │              └─ SSLCommerz (init + validation API + IPN)
   │            └─ Cloudinary (server only SIGNS; the browser uploads directly)
   ▼
Prisma 6 ──► Neon PostgreSQL (pooled URL for the app, direct URL for migrations)
Open-Meteo (weather, no key)   OpenStreetMap tiles (maps, no key)
```

## Principles
- **Role and status come from the database**, never from the client or token claims. Suspended users get 403. `demo_` users can never authenticate.
- **Money is computed on the server**: order totals come from stored line items, commission from `COMMISSION_PERCENT`, and an order becomes PAID only after the SSLCommerz validation API confirms status, amount, currency and tran_id (idempotent IPN, single DB transaction).
- **Free hosting aware**: the API sleeps after ~15 min idle. The client shows "Server is waking up" after 4 s and retries (GET: 3 attempts); the sockets reconnect with backoff and a fresh token; Prisma retries transient connection errors (Neon waking up).
- **No local disk**: images go straight to Cloudinary; data files are read-only and shipped with the server.

## Server layout
| Folder | Purpose |
|---|---|
| `src/config/env.ts` | zod-validated environment, empty string = unset, fails fast listing every missing variable |
| `src/middleware/` | auth (Firebase), rbac, validate (zod), error, rate limits |
| `src/routes/` | one router per area (auth, users, products, listings, bids, orders, payments, prices, ai, uploads, location, geo, weather, admin, sms) |
| `src/services/` | business logic (orders, payments, forecast, AI, geo, SMS, weather) |
| `src/sockets/` | handshake auth, rooms, order chat / delivery location |
| `src/lib/` | prisma (with retry), firebase, cloudinary, money, stats, validators, data paths |
| `scripts/` | `start.cjs` (DB prepare + boot), `import-prices.ts`, `eval-diagnose.ts` |
| `test/` | `node:test` suites (run with `npm test`) |

## Order lifecycle
`CREATED → (PAYMENT_PENDING → PAID) → PICKED_UP → IN_TRANSIT → DELIVERED`. COD skips the payment states; on delivery the driver confirmation records a successful COD payment. Admin assigns the driver once the order is paid (or is COD).
