import test from "node:test";
import assert from "node:assert/strict";
import { answerBlocks } from "../app/answerBlocks.ts";

test("streaming and saved comparisons preserve text, citations and escaped pipes", () => {
  const header = "\\| Plan | Terms |\n\\| --- | --- |\n";
  assert.deepEqual(answerBlocks(header), [
    { headers: ["Plan", "Terms"], rows: [] },
  ]);
  assert.deepEqual(
    answerBlocks(
      "Summary\n\n" +
        header +
        "\\| A | 20% &#124; [A §6.4] |\n| B | 10% \\| <script> |\nNotes",
    ),
    [
      "Summary",
      {
        headers: ["Plan", "Terms"],
        rows: [
          ["A", "20% | [A §6.4]"],
          ["B", "10% | <script>"],
        ],
      },
      "Notes",
    ],
  );
  assert.deepEqual(answerBlocks("A | B\nNo divider"), ["A | B\nNo divider"]);
});
