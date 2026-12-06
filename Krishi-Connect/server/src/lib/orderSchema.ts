import { z } from "zod";

export const orderInputSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("INPUT"),
    paymentMethod: z.enum(["COD", "ONLINE"]),
    deliveryAddress: z.string().trim().min(5).max(300),
    deliveryLat: z.number().min(-90).max(90).optional(),
    deliveryLng: z.number().min(-180).max(180).optional(),
    items: z
      .array(z.object({ productId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(100000) }))
      .min(1)
      .max(30),
  }),
  z.object({
    type: z.literal("PRODUCE"),
    paymentMethod: z.enum(["COD", "ONLINE"]),
    deliveryAddress: z.string().trim().min(5).max(300),
    deliveryLat: z.number().min(-90).max(90).optional(),
    deliveryLng: z.number().min(-180).max(180).optional(),
    bidId: z.string().min(1).max(64),
  }),
]);
export type OrderInput = z.infer<typeof orderInputSchema>;
