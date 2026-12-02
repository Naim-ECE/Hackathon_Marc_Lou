import rateLimit from "express-rate-limit";

const base = {
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: "Too many requests, please try again shortly." } },
} as const;

const FIFTEEN_MIN = 15 * 60 * 1000;

export const globalLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 600 });
export const authLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 60 });
export const paymentLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 40 });
export const ipnLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 300 });
export const smsLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 60 });
/** 10 AI calls per 15 minutes per user. Must run after requireAuth. */
export const aiLimiter = rateLimit({
  ...base,
  windowMs: FIFTEEN_MIN,
  limit: 10,
  keyGenerator: (req) => req.user?.id ?? "anonymous",
  message: { error: { message: "AI limit reached (10 per 15 minutes). Please try again shortly." } },
});
