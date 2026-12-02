import { z } from "zod";
import { env } from "../config/env";

export const cloudinaryImageUrl = z
  .string()
  .url()
  .max(500)
  .refine((value) => {
    try {
      const u = new URL(value);
      if (u.protocol !== "https:" || u.hostname !== "res.cloudinary.com") return false;
      const cloud = env.CLOUDINARY_CLOUD_NAME;
      return cloud ? u.pathname.startsWith(`/${cloud}/`) : true;
    } catch {
      return false;
    }
  }, "Image must be hosted on this project's Cloudinary account");

export const phoneBd = z.string().regex(/^(?:\+?88)?01[3-9]\d{8}$/, "Invalid Bangladesh mobile number");

export const money = z.coerce.number().positive().max(100_000_000);
