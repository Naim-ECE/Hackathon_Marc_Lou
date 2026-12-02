import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

// An empty string means "not set" everywhere in this file.
const raw: Record<string, string | undefined> = {};
for (const [key, value] of Object.entries(process.env)) {
  raw[key] = value === undefined || value.trim() === "" ? undefined : value.trim();
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(10000),
  COMMISSION_PERCENT: z.coerce.number().min(0).max(50).default(3),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  SSLCOMMERZ_IS_LIVE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  CLIENT_URLS: z.string().optional(),
  SERVER_PUBLIC_URL: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  SSLCOMMERZ_STORE_ID: z.string().optional(),
  SSLCOMMERZ_STORE_PASSWORD: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
});

const parsed = schema.safeParse(raw);
if (!parsed.success) {
  console.error("Invalid environment variables:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}
const e = parsed.data;
const isProd = e.NODE_ENV === "production";

const alwaysRequired = [
  "CLIENT_URLS",
  "DATABASE_URL",
  "DIRECT_URL",
  "FIREBASE_PROJECT_ID",
  "FIREBASE_CLIENT_EMAIL",
  "FIREBASE_PRIVATE_KEY",
] as const;
const prodRequired = [
  "SERVER_PUBLIC_URL",
  "GEMINI_API_KEY",
  "SSLCOMMERZ_STORE_ID",
  "SSLCOMMERZ_STORE_PASSWORD",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
] as const;

const required: readonly (keyof typeof e)[] = isProd ? [...alwaysRequired, ...prodRequired] : alwaysRequired;
const missing = required.filter((k) => !e[k]);
if (missing.length > 0) {
  console.error(
    `Missing required environment variables (${missing.length}): ${missing.join(", ")}.\n` +
      "Fill them in server/.env (local) or in the Render dashboard (production).",
  );
  process.exit(1);
}

function normaliseOrigins(list: string): string[] {
  const origins: string[] = [];
  for (const part of list.split(",")) {
    const value = part.trim();
    if (!value) continue;
    if (value.includes("*")) {
      console.error(`CLIENT_URLS must contain exact origins, wildcards are not allowed: ${value}`);
      process.exit(1);
    }
    try {
      origins.push(new URL(value).origin);
    } catch {
      console.error(`CLIENT_URLS contains an invalid URL: ${value}`);
      process.exit(1);
    }
  }
  return origins;
}

const clientUrls = normaliseOrigins(e.CLIENT_URLS ?? "");
if (clientUrls.length === 0) {
  console.error("CLIENT_URLS must contain at least one origin.");
  process.exit(1);
}

const features = {
  ai: Boolean(e.GEMINI_API_KEY),
  payments: Boolean(e.SSLCOMMERZ_STORE_ID && e.SSLCOMMERZ_STORE_PASSWORD && e.SERVER_PUBLIC_URL),
  uploads: Boolean(e.CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET),
};

if (!isProd) {
  if (!features.ai) console.warn("[env] GEMINI_API_KEY missing: AI features are disabled.");
  if (!features.payments) console.warn("[env] SSLCOMMERZ_* / SERVER_PUBLIC_URL missing: online payments are disabled.");
  if (!features.uploads) console.warn("[env] CLOUDINARY_* missing: image uploads are disabled.");
}
if (!e.ADMIN_EMAILS) console.warn("[env] ADMIN_EMAILS is empty: nobody can be promoted to ADMIN.");

export const env = {
  NODE_ENV: e.NODE_ENV,
  isProd,
  PORT: e.PORT,
  COMMISSION_PERCENT: e.COMMISSION_PERCENT,
  GEMINI_MODEL: e.GEMINI_MODEL,
  GEMINI_API_KEY: e.GEMINI_API_KEY,
  SSLCOMMERZ_IS_LIVE: e.SSLCOMMERZ_IS_LIVE,
  SSLCOMMERZ_STORE_ID: e.SSLCOMMERZ_STORE_ID,
  SSLCOMMERZ_STORE_PASSWORD: e.SSLCOMMERZ_STORE_PASSWORD,
  SERVER_PUBLIC_URL: e.SERVER_PUBLIC_URL?.replace(/\/+$/, ""),
  CLOUDINARY_CLOUD_NAME: e.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: e.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: e.CLOUDINARY_API_SECRET,
  FIREBASE_PROJECT_ID: e.FIREBASE_PROJECT_ID as string,
  FIREBASE_CLIENT_EMAIL: e.FIREBASE_CLIENT_EMAIL as string,
  FIREBASE_PRIVATE_KEY: (e.FIREBASE_PRIVATE_KEY as string).replace(/\\n/g, "\n"),
  clientUrls,
  adminEmails: new Set(
    (e.ADMIN_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  ),
  features,
};
