import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Payment } from "./memberRecords";

export async function receiptPdf(payment: Payment) {
  if (payment.status !== "paid" || !payment.paid_on)
    throw new Error("A confirmed payment is required.");
  const pdf = await PDFDocument.create();
  pdf.setTitle("SurakshaSetu · Premium payment receipt");
  pdf.setAuthor("SurakshaSetu");
  const page = pdf.addPage([595, 842]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.06, 0.13, 0.22),
    teal = rgb(0.02, 0.4, 0.34),
    muted = rgb(0.31, 0.37, 0.44);
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    font = regular,
    color = navy,
    width = 499,
  ) => {
    const fit = Math.min(size, width / font.widthOfTextAtSize(value, 1));
    page.drawText(value, { x, y, size: fit, font, color });
  };
  const rule = (y: number) =>
    page.drawLine({
      start: { x: 48, y },
      end: { x: 547, y },
      color: rgb(0.84, 0.87, 0.89),
      thickness: 1,
    });
  page.drawSvgPath("M2 29Q22 -15 42 29M9 31Q22 1 35 31M16 33Q22 18 28 33", {
    x: 48,
    y: 796,
    borderWidth: 4,
    borderColor: teal,
  });
  text("SurakshaSetu", 105, 768, 21, bold);
  text("PREMIUM PAYMENTS", 439, 771, 10, bold, muted);
  rule(739);
  text("Payment receipt", 48, 679, 30, bold);
  text(payment.plan_name, 48, 644, 18, regular, muted);
  page.drawRectangle({
    x: 48,
    y: 503,
    width: 499,
    height: 106,
    color: rgb(0.925, 0.97, 0.96),
  });
  text("AMOUNT RECEIVED", 70, 578, 10, bold, teal);
  text(
    "INR " + payment.amount.toLocaleString("en-IN"),
    70,
    535,
    30,
    bold,
    navy,
    320,
  );
  text("PAID", 480, 545, 13, bold, teal);
  const fields = [
    [
      "Payment date",
      new Date(payment.paid_on + "T12:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    ],
    ["Installment", String(payment.installment_no)],
    ["Policy ID", payment.policy_id],
    ["Payment ID", payment.id],
  ];
  fields.forEach(([key, value], i) => {
    const y = 450 - 54 * i;
    text(key, 48, y, 12, regular, muted);
    text(value, 193, y, 13, bold, navy, 354);
    rule(y - 21);
  });
  text("Keep this receipt for your records.", 48, 201, 13, bold);
  text(
    "For payment questions, include your payment ID in a support request.",
    48,
    177,
    12,
    regular,
    muted,
  );
  rule(99);
  text("SurakshaSetu", 48, 71, 11, bold, teal);
  text("Electronic receipt   /   1 of 1", 417, 71, 10, regular, muted);
  return pdf.save();
}
