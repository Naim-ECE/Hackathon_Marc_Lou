import "./env-setup";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ols } from "../src/lib/stats";

test("ols recovers an exact line", () => {
  const { slope, intercept } = ols([0, 1, 2, 3], [10, 12, 14, 16]);
  assert.equal(slope, 2);
  assert.equal(intercept, 10);
});

test("ols of a flat series has zero slope", () => {
  const { slope } = ols([0, 1, 2, 3, 4], [5, 5, 5, 5, 5]);
  assert.equal(slope, 0);
});

test("ols handles a single repeated x without dividing by zero", () => {
  const { slope } = ols([1, 1, 1], [2, 4, 6]);
  assert.equal(slope, 0);
});
