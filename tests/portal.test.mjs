import assert from "node:assert/strict";
import { test } from "node:test";
import {
  approval,
  matchesFile,
  sessionTransition,
} from "../app/portalChecks.ts";
import { returnDestination } from "../app/api.ts";

test("return destinations are single use and limited to local portal paths", () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const items = new Map();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => items.get(key),
      removeItem: (key) => items.delete(key),
    },
  });
  try {
    for (const path of [
      "/claims?claim=CLM-" + "a".repeat(32),
      "/payments/abc-123",
      "/plans?review=KUT02",
      "/chat",
    ]) {
      items.set("returnTo", path);
      assert.equal(returnDestination(), path);
      assert.equal(returnDestination(), "/dashboard");
    }
    for (const path of [
      "//other.example",
      "https://other.example",
      "/payments/../login",
      "/claims?claim=bad",
      "/login",
    ]) {
      items.set("returnTo", path);
      assert.equal(returnDestination(), "/dashboard");
    }
  } finally {
    if (saved) Object.defineProperty(globalThis, "sessionStorage", saved);
    else delete globalThis.sessionStorage;
  }
});

test("expired session keeps identity until the same account returns", () => {
  assert.equal(sessionTransition(undefined, null), "accept");
  assert.equal(sessionTransition("a", null), "lock");
  assert.equal(sessionTransition("a", "a"), "accept");
  assert.equal(sessionTransition("a", "b"), "reload");
});

test("deductions must each be positive whole rupees even when the total looks valid", () => {
  for (const amounts of [
    [-1, 11],
    [0, 10],
    [0.5, 9.5],
    [NaN],
    [100],
    [101],
    [],
  ]) {
    assert.equal(
      approval(
        100,
        90,
        amounts.map((amount) => ({ amount })),
      ).valid,
      false,
    );
  }
  const result = approval(100, 90, [{ amount: 4 }, { amount: 6 }]);
  assert.equal(result.valid, true);
  assert.equal(result.amount, 90);
});

test("downloads reject mismatched and truncated signatures", () => {
  for (const [ext, bytes] of [
    ["png", [137, 80, 78, 71, 13, 10, 26, 10]],
    ["jpg", [255, 216, 255]],
    ["pdf", [37, 80, 68, 70, 45]],
  ]) {
    const data = Uint8Array.from(bytes);
    assert.ok(matchesFile(ext, data));
    assert.equal(matchesFile(ext, data.slice(0, -1)), false);
    assert.equal(matchesFile(ext === "jpg" ? "pdf" : "jpg", data), false);
  }
});
