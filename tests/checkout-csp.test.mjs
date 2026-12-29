import assert from "node:assert/strict";
import { test } from "node:test";
import config from "../next.config.ts";

test("production checkout CSP limits scripts and connections to approved origins", async () => {
  const previous = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    const rules = await config.headers();
    const policy = rules
      .find((rule) => rule.source === "/:path*")
      .headers.find((h) => h.key === "Content-Security-Policy").value;
    const directives = new Map(
      policy.split(";").map((part) => {
        const [key, ...values] = part.trim().split(/\s+/);
        return [key, new Set(values)];
      }),
    );
    assert.deepEqual(
      directives.get("script-src"),
      new Set(["'self'", "'unsafe-inline'", "https://checkout.razorpay.com"]),
    );
    assert.deepEqual(
      directives.get("connect-src"),
      new Set([
        "'self'",
        "https://checkout.razorpay.com",
        "https://api.razorpay.com",
        "https://lumberjack.razorpay.com",
      ]),
    );
    assert.deepEqual(directives.get("form-action"), new Set(["'self'"]));
    assert.deepEqual(directives.get("frame-ancestors"), new Set(["'none'"]));
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test("API downloads have a sandbox override after the application CSP", async () => {
  const rules = await config.headers();
  const pages = rules.findIndex((rule) => rule.source === "/:path*");
  const api = rules.findIndex((rule) => rule.source === "/api/:path*");
  assert.ok(pages >= 0 && api > pages);
  const policy = rules[api].headers.find(
    (header) => header.key === "Content-Security-Policy",
  ).value;
  const directives = policy.split(";").map((s) => s.trim());
  assert.ok(directives.includes("sandbox"));
  assert.ok(directives.includes("default-src 'none'"));
});
