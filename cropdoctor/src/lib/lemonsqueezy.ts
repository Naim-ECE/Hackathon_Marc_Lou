import { createHmac } from "crypto";
import { safeEqualHex } from "./crypto";
import { env, need } from "./env";
import { ApiError } from "./http";
import { PACKS, type Pack } from "./pricing";

const API = "https://api.lemonsqueezy.com/v1";

export function variantIdFor(pack: Pack["id"]): string {
  const { LEMONSQUEEZY_VARIANT_STARTER, LEMONSQUEEZY_VARIANT_PRO } = env();
  const id = pack === "starter" ? LEMONSQUEEZY_VARIANT_STARTER : LEMONSQUEEZY_VARIANT_PRO;
  if (!id) throw new ApiError(503, "Checkout is not configured.", "NOT_CONFIGURED");
  return id;
}

/** Maps a Lemon Squeezy variant id back to our pack. Credits are derived from THIS, never from client data. */
export function packForVariant(variantId: string | number): Pack | null {
  const id = String(variantId);
  const e = env();
  if (e.LEMONSQUEEZY_VARIANT_STARTER === id) return PACKS.find((p) => p.id === "starter") ?? null;
  if (e.LEMONSQUEEZY_VARIANT_PRO === id) return PACKS.find((p) => p.id === "pro") ?? null;
  return null;
}

export async function createCheckout(args: { pack: Pack["id"]; userId: string; email: string }): Promise<string> {
  const { LEMONSQUEEZY_API_KEY, LEMONSQUEEZY_STORE_ID, APP_URL } = need("LEMONSQUEEZY_API_KEY", "LEMONSQUEEZY_STORE_ID", "APP_URL");
  const res = await fetch(`${API}/checkouts`, {
    method: "POST",
    headers: { Accept: "application/vnd.api+json", "Content-Type": "application/vnd.api+json", Authorization: `Bearer ${LEMONSQUEEZY_API_KEY}` },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          test_mode: env().testMode,
          checkout_data: { email: args.email, custom: { user_id: args.userId, pack: args.pack } },
          product_options: { redirect_url: `${APP_URL.replace(/\/+$/, "")}/success` },
        },
        relationships: {
          store: { data: { type: "stores", id: String(LEMONSQUEEZY_STORE_ID) } },
          variant: { data: { type: "variants", id: variantIdFor(args.pack) } },
        },
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    console.error("Lemon Squeezy checkout failed", res.status, await res.text().catch(() => ""));
    throw new ApiError(502, "We could not start the checkout. Please try again.", "CHECKOUT_FAILED");
  }
  const body = (await res.json()) as { data?: { attributes?: { url?: string } } };
  const url = body.data?.attributes?.url;
  if (!url) throw new ApiError(502, "We could not start the checkout. Please try again.", "CHECKOUT_FAILED");
  return url;
}

/** Lemon Squeezy signs the RAW body with HMAC-SHA256 (hex) in the X-Signature header. */
export function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature.trim().toLowerCase());
}

export interface ParsedEvent {
  name: string;
  orderId: string;
  email: string;
  status: string;
  testMode: boolean;
  amountCents: number;
  currency: string;
  variantId: string | null;
  userId: string | null;
}

interface RawEvent {
  meta?: { event_name?: string; test_mode?: boolean; custom_data?: { user_id?: string } };
  data?: {
    id?: string | number;
    attributes?: {
      status?: string;
      user_email?: string;
      total?: number;
      currency?: string;
      test_mode?: boolean;
      first_order_item?: { variant_id?: number | string };
    };
  };
}

export function parseEvent(payload: unknown): ParsedEvent | null {
  const p = payload as RawEvent;
  const a = p?.data?.attributes;
  if (!p?.meta?.event_name || p.data?.id === undefined || !a) return null;
  return {
    name: p.meta.event_name,
    orderId: String(p.data.id),
    email: (a.user_email ?? "").toLowerCase(),
    status: a.status ?? "",
    testMode: Boolean(a.test_mode ?? p.meta.test_mode),
    amountCents: Number(a.total ?? 0),
    currency: a.currency ?? "USD",
    variantId: a.first_order_item?.variant_id !== undefined ? String(a.first_order_item.variant_id) : null,
    userId: p.meta.custom_data?.user_id ?? null,
  };
}
