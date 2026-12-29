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

test("document downloads preserve the authenticated PDF stream and prevent caching", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.headers.Authorization, "Bearer test-token");
    assert.equal(init.cache, "no-store");
    return new Response("%PDF-1.7", {
      headers: { "content-type": "application/pdf; charset=binary" },
    });
  });
  for (const kind of ["receipt", "certificate", "wording"]) {
    const path = ["me", "documents", kind, "ABC-123"];
    const req = new NextRequest("http://internal/api/" + path.join("/"), {
      headers: { cookie: "setu=test-token" },
    });
    const res = await GET(req, { params: Promise.resolve({ path }) });
    assert.equal(await res.text(), "%PDF-1.7");
    assert.equal(res.headers.get("content-type"), "application/pdf");
    assert.equal(res.headers.get("content-security-policy"), "sandbox");
    assert.match(res.headers.get("cache-control"), /no-store/);
    assert.match(res.headers.get("content-disposition"), /^attachment/);
  }
});

test("document proxy rejects arbitrary files, owner overrides and writes", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("unexpected upstream");
  });
  for (const [url, status] of [
    ["me/documents/other/ABC", 404],
    ["me/documents/receipt/abc?customer_id=xyz", 422],
  ]) {
    const res = await GET(new NextRequest("http://internal/api/" + url), {
      params: Promise.resolve({ path: url.split("?")[0].split("/") }),
    });
    assert.equal(res.status, status);
  }
  assert.equal((await post("me/documents/receipt/abc")).status, 404);
  assert.equal(fetch.mock.callCount(), 0);
});

test("claim proxy streams private files and rejects invalid scopes", async (t) => {
  const id = "CLM-" + "a".repeat(32);
  const file = "b".repeat(32);
  const mocked = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.headers.Authorization, "Bearer synthetic");
    return new Response("binary", {
      headers: { "content-type": "image/png; charset=binary" },
    });
  });
  async function get(path) {
    return GET(
      new NextRequest("http://internal/api/" + path, {
        headers: { cookie: "setu=synthetic" },
      }),
      { params: Promise.resolve({ path: path.split("?")[0].split("/") }) },
    );
  }
  const response = await get("me/cases/" + id + "/files/" + file);
  assert.equal(await response.text(), "binary");
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.match(response.headers.get("content-disposition"), /attachment/);
  assert.equal(
    (await get("me/cases/" + id + "?customer_id=other")).status,
    422,
  );
  assert.equal((await get("me/cases/" + id + "/action")).status, 404);
  assert.equal(
    (await post("me/cases/" + id + "/action", { "content-length": "14000000" }))
      .status,
    413,
  );
  assert.equal(mocked.mock.callCount(), 1);
});

test("POST limits count streamed bytes and accept empty reviewer checks", async (t) => {
  const upstream = t.mock.method(global, "fetch", async () =>
    Response.json({ ok: true }),
  );
  const path = "me/cases/CLM-" + "a".repeat(32) + "/check";
  assert.equal((await post(path, { "content-length": "invalid" })).status, 400);
  const req = new NextRequest("http://internal/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "₹".repeat(350000),
  });
  assert.equal(
    (await POST(req, { params: Promise.resolve({ path: ["chat"] }) })).status,
    413,
  );
  assert.equal(upstream.mock.callCount(), 0);
  const check = new NextRequest("http://internal/api/" + path, {
    method: "POST",
  });
  assert.equal(
    (await POST(check, { params: Promise.resolve({ path: path.split("/") }) }))
      .status,
    200,
  );
  assert.equal(upstream.mock.callCount(), 1);
});

test("malformed successful upstream responses become gateway failures", async (t) => {
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("<html>unavailable</html>"),
  );
  assert.equal((await post("chat")).status, 502);
  fetch.mock.mockImplementation(
    async () =>
      new Response("{", {
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }),
  );
  assert.equal((await post("chat")).status, 502);
});
test("payment detail is a single authenticated read with no owner parameter", async (t) => {
  const path = ["me", "payments", "pay_demo"];
  const get = (q) =>
    GET(
      new NextRequest("http://internal/api/" + path.join("/") + q, {
        headers: { cookie: "setu=fixture" },
      }),
      { params: Promise.resolve({ path }) },
    );
  const fetch = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(url, /me\/payments\/pay_demo$/);
    assert.equal(init.headers.Authorization, "Bearer fixture");
    return Response.json({ payment: { id: "pay_demo" } });
  });
  assert.equal((await get("?customer_id=other")).status, 422);
  assert.equal((await get("")).status, 200);
  assert.equal(fetch.mock.callCount(), 1);
});

test("all rate limited calls retain server retry timing", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { detail: "Slow down" },
      { status: 429, headers: { "Retry-After": "17" } },
    ),
  );
  for (const path of ["auth/email/otp", "auth/email/access", "chat"]) {
    const response = await post(path);
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "17");
  }
});

test("chat forwards retry timing while a public answer is in progress", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { detail: "This answer is still being prepared. Please retry." },
      { status: 503, headers: { "Retry-After": "5" } },
    ),
  );
  const response = await post("chat");
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "5");
});
