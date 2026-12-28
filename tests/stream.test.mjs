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
