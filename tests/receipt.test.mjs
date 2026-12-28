import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { receiptPdf } from "../app/receipt.ts";

const payment = {
  id: "receipt-001",
  policy_id: "policy-123",
  amount: 7250,
  status: "paid",
  paid_on: "2026-12-28",
  plan_name: "Sampoorna Premier",
  installment_no: 1,
};

test("a posted installment produces a branded single-page PDF", async () => {
  const pdf = await PDFDocument.load(await receiptPdf(payment));
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getAuthor(), "SurakshaSetu");
  assert.match(pdf.getTitle(), /payment receipt/);
});

test("unconfirmed and undated payments have no receipt", async () => {
  for (const status of ["pending", "failed", "refunded", "review"]) {
    await assert.rejects(receiptPdf({ ...payment, status }), /confirmed/);
  }
  await assert.rejects(receiptPdf({ ...payment, paid_on: null }), /confirmed/);
});
