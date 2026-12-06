import "./env-setup";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import express from "express";
import type { Server } from "node:http";
import { z } from "zod";
import { asyncHandler, HttpError } from "../src/lib/http";
import { errorHandler, notFound } from "../src/middleware/error";
import { requireRole } from "../src/middleware/rbac";
import { validate, valid } from "../src/middleware/validate";
import { cloudinaryImageUrl, phoneBd } from "../src/lib/validators";

let server: Server;
let base = "";

before(async () => {
  const app = express();
  app.use(express.json());
  const body = z.object({ n: z.number().int().min(1) });
  app.post("/echo", validate({ body }), (_req, res) => {
    res.json(valid<{ body: z.infer<typeof body> }>(res).body);
  });
  app.get("/boom", asyncHandler(async () => {
    throw new HttpError(418, "teapot");
  }));
  app.get("/crash", asyncHandler(async () => {
    throw new Error("secret internal detail");
  }));
  app.get("/admin", (req, _res, next) => {
    req.user = { id: "u1", role: "BUYER" } as never;
    next();
  }, requireRole("ADMIN"), (_req, res) => res.json({ ok: true }));
  app.use(notFound);
  app.use(errorHandler);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.close();
});

test("validate rejects bad bodies with 400 and accepts good ones", async () => {
  const bad = await fetch(`${base}/echo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: 0 }) });
  assert.equal(bad.status, 400);
  const good = await fetch(`${base}/echo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: 5 }) });
  assert.deepEqual(await good.json(), { n: 5 });
});

test("HttpError keeps its status and message", async () => {
  const res = await fetch(`${base}/boom`);
  assert.equal(res.status, 418);
  assert.equal(((await res.json()) as { error: { message: string } }).error.message, "teapot");
});

test("unknown errors become 500 and unknown routes 404", async () => {
  assert.equal((await fetch(`${base}/crash`)).status, 500);
  assert.equal((await fetch(`${base}/nope`)).status, 404);
});

test("requireRole blocks the wrong role with 403", async () => {
  assert.equal((await fetch(`${base}/admin`)).status, 403);
});

test("validators accept only this project's Cloudinary URLs and BD phones", () => {
  assert.equal(cloudinaryImageUrl.safeParse("https://res.cloudinary.com/democloud/image/upload/v1/a.jpg").success, true);
  assert.equal(cloudinaryImageUrl.safeParse("https://res.cloudinary.com/othercloud/image/upload/v1/a.jpg").success, false);
  assert.equal(cloudinaryImageUrl.safeParse("http://res.cloudinary.com/democloud/a.jpg").success, false);
  assert.equal(cloudinaryImageUrl.safeParse("https://evil.example.com/democloud/a.jpg").success, false);
  assert.equal(phoneBd.safeParse("01712345678").success, true);
  assert.equal(phoneBd.safeParse("+8801712345678").success, true);
  assert.equal(phoneBd.safeParse("12345").success, false);
});
