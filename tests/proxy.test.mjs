import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { NextRequest } from "next/server.js";

// Node's native TS loader needs an explicit .js suffix for Next's server entry.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier === "next/server" ? "next/server.js" : specifier,
      context,
    );
  },
});
const { GET, POST } = await import("../app/api/[...path]/route.ts");
hooks.deregister();

function post(path, headers = {}) {
  return POST(
    new NextRequest("http://internal/api/" + path, {
      method: "POST",
      body: "{}",
      headers: { "Content-Type": "application/json", ...headers },
    }),
    { params: Promise.resolve({ path: path.split("/") }) },
  );
}

test("TLS termination still sets a secure production cookie", async (t) => {
  const mode = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  t.after(() => {
    if (mode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = mode;
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ access_token: "fixture-token", expires_in: 3600 }),
  );
  const res = await post("auth/email/access");
  assert.match(res.headers.get("set-cookie"), /; Secure/i);
  assert.match(res.headers.get("set-cookie"), /; HttpOnly/i);
  assert.deepEqual(await res.json(), { ok: true });
});

test("proxy forwards accept and returns an open stream before completion", async (t) => {
  let source;
  const stream = new ReadableStream({
    start(controller) {
      source = controller;
    },
  });
  t.mock.method(globalThis, "fetch", async (_, init) => {
    assert.equal(init.headers.Accept, "text/event-stream");
    return new Response(stream, {
      headers: { "Content-Type": "text/event-stream" },
    });
  });
  const result = await post("chat", { Accept: "text/event-stream" });
  assert.equal(result.headers.get("x-accel-buffering"), "no");
  assert.equal(result.body, stream);
  source.close();
});

test("pagination forwarding excludes owner selectors", async (t) => {
  const params = Promise.resolve({ path: ["me", "policy"] });
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ policies: [] }),
  );
  const get = (query) =>
    GET(new NextRequest("http://internal/api/me/policy?" + query), { params });
  assert.equal((await get("customer_id=other")).status, 422);
  assert.equal((await get("limit=5&offset=10")).status, 200);
  assert.equal(fetch.mock.callCount(), 1);
  assert.match(fetch.mock.calls[0].arguments[0], /policy\?limit=5&offset=10$/);
});
