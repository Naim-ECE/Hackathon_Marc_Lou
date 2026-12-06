import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { beforeEach, test } from "node:test";
import { packForVariant, parseEvent, verifySignature } from "../src/lib/lemonsqueezy";

beforeEach(() => {
  process.env.LEMONSQUEEZY_VARIANT_STARTER = "111";
  process.env.LEMONSQUEEZY_VARIANT_PRO = "222";
});

const sign = (body: string, secret: string): string => createHmac("sha256", secret).update(body).digest("hex");

test("a correct HMAC signature of the raw body is accepted", () => {
  const body = JSON.stringify({ hello: "world" });
  assert.equal(verifySignature(body, sign(body, "s3cret"), "s3cret"), true);
});

test("wrong secret, tampered body, missing or malformed signatures are rejected", () => {
  const body = JSON.stringify({ credits: 1 });
  assert.equal(verifySignature(body, sign(body, "other"), "s3cret"), false);
  assert.equal(verifySignature(body + " ", sign(body, "s3cret"), "s3cret"), false);
  assert.equal(verifySignature(body, null, "s3cret"), false);
  assert.equal(verifySignature(body, "not-hex", "s3cret"), false);
  assert.equal(verifySignature(body, "", "s3cret"), false);
});

test("credits come from the variant id, not from anything the client can send", () => {
  assert.equal(packForVariant("111")?.credits, 20);
  assert.equal(packForVariant(222)?.credits, 100);
  assert.equal(packForVariant("999"), null);
});

test("order events are parsed, including test mode and custom data", () => {
  const e = parseEvent({
    meta: { event_name: "order_created", test_mode: false, custom_data: { user_id: "u1" } },
    data: { id: "42", attributes: { status: "paid", user_email: "A@B.com", total: 1900, currency: "USD", test_mode: false, first_order_item: { variant_id: 111 } } },
  });
  assert.deepEqual(e, { name: "order_created", orderId: "42", email: "a@b.com", status: "paid", testMode: false, amountCents: 1900, currency: "USD", variantId: "111", userId: "u1" });
  assert.equal(parseEvent({ nope: true }), null);
  assert.equal(parseEvent(null), null);
});
