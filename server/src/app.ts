import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { errorHandler, notFound } from "./middleware/error";
import { globalLimiter } from "./middleware/rateLimit";
import { adminRouter } from "./routes/admin";
import { aiRouter } from "./routes/ai";
import { authRouter } from "./routes/auth";
import { bidsRouter } from "./routes/bids";
import { geoRouter } from "./routes/geo";
import { listingsRouter } from "./routes/listings";
import { locationRouter } from "./routes/location";
import { ordersRouter } from "./routes/orders";
import { paymentsRouter } from "./routes/payments";
import { cropsRouter, pricesRouter } from "./routes/prices";
import { productsRouter, vendorRouter } from "./routes/products";
import { smsRouter } from "./routes/sms";
import { uploadsRouter } from "./routes/uploads";
import { usersRouter } from "./routes/users";
import { weatherRouter } from "./routes/weather";

export const app = express();
app.set("trust proxy", 1);

const health: express.RequestHandler = (_req, res) => {
  res.json({ status: "ok", uptime: Math.round(process.uptime()) });
};
// Registered before the limiter so platform health checks are never throttled.
app.get("/health", health);

app.use(helmet());
app.use(
  cors({
    // Exact-origin allowlist. Requests without an Origin (server-to-server, curl) are not browsers.
    origin: (origin, callback) => callback(null, !origin || env.clientUrls.includes(origin)),
    credentials: true,
  }),
);
app.use(morgan(env.isProd ? "combined" : "dev"));
app.use(globalLimiter);
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "100kb" })); // SSLCommerz IPN/redirect posts

app.get("/api/health", health);
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/crops", cropsRouter);
app.use("/api/prices", pricesRouter);
app.use("/api/products", productsRouter);
app.use("/api/vendor", vendorRouter);
app.use("/api/listings", listingsRouter);
app.use("/api/bids", bidsRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/uploads", uploadsRouter);
app.use("/api/geo", geoRouter);
app.use("/api/weather", weatherRouter);
app.use("/api/location", locationRouter);
app.use("/api/ai", aiRouter);
app.use("/api/sms", smsRouter);
app.use("/api/admin", adminRouter);

app.use(notFound);
app.use(errorHandler);
