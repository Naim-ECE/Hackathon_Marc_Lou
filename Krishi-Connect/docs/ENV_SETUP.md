# Environment setup

Step-by-step usage is in [SETUP_GUIDE.md](SETUP_GUIDE.md). In production the server will not start while any required value is empty, so when deploying before you know the final URLs use temporary placeholders (see SETUP_GUIDE part 9) and replace them afterwards.

Real values live only in gitignored local files (`server/.env`, `client/.env.local`) and in the hosting dashboards. Empty strings (`KEY=""`) count as "not set"; the server prints one error listing every missing required variable and exits.

## Order in which the link values become known

1. Deploy the server on **Render** first, which gives the **Render URL**.
2. Deploy the client on **Vercel** using the Render URL, which gives the **Vercel production URL**.
3. Go back to Render and fill `CLIENT_URLS` (Vercel URL) and `SERVER_PUBLIC_URL` (Render URL), then redeploy the server.

The four **LINK VARIABLES** are `CLIENT_URLS`, `SERVER_PUBLIC_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`. Leave them empty locally until you know them (locally use `http://localhost:3000` for `CLIENT_URLS`).

## Server variables

| Variable | Goes in | Where to get it | Example format |
|---|---|---|---|
| `NODE_ENV` | Local file / Render (set by `render.yaml`) | Fixed value | `development` or `production` |
| `PORT` | Local file / Render (injected) | Fixed value | `10000` |
| `CLIENT_URLS` **(LINK)** | Local file / Render dashboard | Your Vercel production URL plus `http://localhost:3000`, exact origins, comma-separated | `https://krishi.vercel.app,http://localhost:3000` |
| `DATABASE_URL` | Local file / Render dashboard | Neon > Connect > **pooled** string (host has `-pooler`); append `&connect_timeout=15` | `postgresql://u:p@ep-x-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&connect_timeout=15` |
| `DIRECT_URL` | Local file / Render dashboard | Neon > Connect > **direct** (non-pooled) string | `postgresql://u:p@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require` |
| `FIREBASE_PROJECT_ID` | Local file / Render dashboard | Firebase > Project settings > Service accounts > private key JSON `project_id` | `krishi-connect-12345` |
| `FIREBASE_CLIENT_EMAIL` | Local file / Render dashboard | Same JSON, `client_email` | `firebase-adminsdk-x@krishi-connect-12345.iam.gserviceaccount.com` |
| `FIREBASE_PRIVATE_KEY` | Local file / Render dashboard | Same JSON, `private_key`; keep the literal `\n` sequences | `"-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"` |
| `CLOUDINARY_CLOUD_NAME` | Local file / Render dashboard | Cloudinary dashboard | `demo-cloud` |
| `CLOUDINARY_API_KEY` | Local file / Render dashboard | Cloudinary > API keys | `123456789012345` |
| `CLOUDINARY_API_SECRET` | Local file / Render dashboard | Cloudinary > API keys | `abCdEf...` |
| `SSLCOMMERZ_STORE_ID` | Local file / Render dashboard | SSLCommerz sandbox/live merchant panel | `krishi6xxxxxxxx` |
| `SSLCOMMERZ_STORE_PASSWORD` | Local file / Render dashboard | SSLCommerz merchant panel | `krishi6xxxxxxxx@ssl` |
| `SSLCOMMERZ_IS_LIVE` | Local file / Render (set by `render.yaml`) | `false` = sandbox, `true` = live | `false` |
| `SERVER_PUBLIC_URL` **(LINK)** | Local file / Render dashboard | Your Render service URL | `https://krishi-server.onrender.com` |
| `GEMINI_API_KEY` | Local file / Render dashboard | Google AI Studio > Get API key | `AIza...` |
| `GEMINI_MODEL` | Local file / Render (set by `render.yaml`) | Confirm the current id in Google AI Studio | `gemini-3.5-flash-lite` |
| `ADMIN_EMAILS` | Local file / Render dashboard | Your own Google email(s), comma-separated | `you@gmail.com,partner@gmail.com` |
| `COMMISSION_PERCENT` | Local file / Render (set by `render.yaml`) | Business decision | `3` |

`GEMINI_API_KEY`, `SSLCOMMERZ_*`, `CLOUDINARY_*` and `SERVER_PUBLIC_URL` are required when `NODE_ENV=production`. In development a missing one only logs a warning and disables that feature.

## Client variables (baked in at build time, so redeploy after changing them)

| Variable | Goes in | Where to get it | Example format |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` **(LINK)** | Local file / Vercel dashboard | Render service URL | `https://krishi-server.onrender.com` |
| `NEXT_PUBLIC_SOCKET_URL` **(LINK)** | Local file / Vercel dashboard | Render service URL (same as above) | `https://krishi-server.onrender.com` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Local file / Vercel dashboard | Firebase > Project settings > Your apps > Web app config | `AIza...` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Local file / Vercel dashboard | Same config, `authDomain` | `krishi-connect-12345.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Local file / Vercel dashboard | Same config, `projectId` | `krishi-connect-12345` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Local file / Vercel dashboard | Same config, `appId` | `1:1234567890:web:abcdef` |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Local file / Vercel dashboard | Cloudinary dashboard | `demo-cloud` |

For local development the client falls back to `http://localhost:10000` if the two URL variables are empty (dev only; production builds never fall back).
