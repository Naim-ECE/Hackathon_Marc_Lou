import "./env-setup";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "@prisma/client";
import { commissionOf, totalFromItems } from "../src/lib/money";
import { orderInputSchema } from "../src/lib/orderSchema";

test("totalFromItems multiplies quantity by unit price exactly", () => {
  const total = totalFromItems([
    { quantity: 3, unitPrice: new Prisma.Decimal("10.10") },
    { quantity: 2.5, unitPrice: new Prisma.Decimal("4") },
  ]);
  assert.equal(total.toFixed(2), "40.30");
});

test("commission is COMMISSION_PERCENT of the total, rounded to 2 dp", () => {
  assert.equal(commissionOf(new Prisma.Decimal("1000"), 3).toFixed(2), "30.00");
  assert.equal(commissionOf(new Prisma.Decimal("33.33"), 3).toFixed(2), "1.00");
});

test("order input rejects empty item lists and unknown types", () => {
  assert.equal(orderInputSchema.safeParse({ type: "INPUT", paymentMethod: "COD", deliveryAddress: "House 1, Rajshahi", items: [] }).success, false);
  assert.equal(orderInputSchema.safeParse({ type: "OTHER" }).success, false);
  assert.equal(
    orderInputSchema.safeParse({ type: "INPUT", paymentMethod: "COD", deliveryAddress: "House 1, Rajshahi", items: [{ productId: "p1", quantity: 2 }] }).success,
    true,
  );
});
