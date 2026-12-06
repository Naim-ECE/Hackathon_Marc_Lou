import { Prisma } from "@prisma/client";

export function commissionOf(total: Prisma.Decimal, percent: number): Prisma.Decimal {
  return total.mul(percent).div(100).toDecimalPlaces(2);
}

/** Recomputes an order total from stored line items (prices snapshotted server-side). */
export function totalFromItems(items: { quantity: number; unitPrice: Prisma.Decimal.Value }[]): Prisma.Decimal {
  return items.reduce((sum, i) => sum.add(new Prisma.Decimal(i.unitPrice).mul(i.quantity)), new Prisma.Decimal(0)).toDecimalPlaces(2);
}
