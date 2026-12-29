import { test } from "node:test";
import assert from "node:assert/strict";
import { readChatEvents, Expired } from "../app/api.ts";

function splitStream(source) {
  const bytes = new TextEncoder().encode(source);
  return new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
}
test("chat handles split UTF-8, CRLF, multiple events and authoritative completion", async () => {
  const stream = splitStream(
    'event: delta\r\ndata: "₹"\r\n\r\nevent: delta\ndata: "100"\n\nevent: done\ndata: {"answer":"final","citations":[]}\n\n',
  );
  const updates = [];
  const result = await readChatEvents(stream, (text) => updates.push(text));
  assert.deepEqual(updates, ["₹", "₹100"]);
  assert.deepEqual(result, { answer: "final", citations: [] });
});
test("expired sessions and truncated streams reject provisional answers", async () => {
  await assert.rejects(
    readChatEvents(
      splitStream('event: error\ndata: {"status":401}\n\n'),
      () => {},
    ),
    Expired,
  );
  await assert.rejects(
    readChatEvents(splitStream('event: delta\ndata: "partial"\n\n'), () => {}),
    /interrupted/,
  );
});

test("malformed SSE never exposes parser errors", async () => {
  for (const source of [
    "event: delta\ndata: {\n\n",
    "event: done\ndata: null\n\n",
  ]) {
    await assert.rejects(
      readChatEvents(splitStream(source), () => {}),
      /interrupted/,
    );
  }
});
test("stop and timeout cancel pending stream reads with safe messages", async () => {
  for (const [name, expected] of [
    ["AbortError", /Generation stopped/],
    ["TimeoutError", /took too long/],
  ]) {
    const controller = new AbortController();
    let cancelled = false;
    const stream = new ReadableStream({
      cancel() {
        cancelled = true;
      },
    });
    const result = readChatEvents(stream, () => {}, controller.signal);
    controller.abort(new DOMException("raw browser details", name));
    await assert.rejects(result, expected);
    assert.equal(cancelled, true);
  }
});
test("malformed stored records and throttling responses", async (t) => {
  const { stored, request, RateLimited } = await import("../app/api.ts");
  assert.equal(stored("missing"), null);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { detail: "Wait" },
      { status: 429, headers: { "Retry-After": "21" } },
    ),
  );
  await assert.rejects(
    request("auth/email/otp", "", {}),
    (e) => e instanceof RateLimited && e.seconds === 21,
  );
});
