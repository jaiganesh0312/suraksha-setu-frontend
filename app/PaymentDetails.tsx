import DocumentDownload from "./DocumentDownload";
import Link from "next/link";
import { ArrowLeft, CircleCheck } from "lucide-react";
import type { Payment } from "./memberRecords";
import { date } from "./recordDate";
import { money } from "./api";

export default function PaymentDetails({
  payment: p,
  support,
}: {
  payment?: Payment;
  support: React.ReactNode;
}) {
  const back = (
    <Link className="receipt-back" href="/payments">
      <ArrowLeft size={16} /> Payment history
    </Link>
  );
  if (!p)
    return (
      <article>
        {back}
        <p>We couldn’t find this payment in your account.</p>
      </article>
    );
  const confirmed = p.status === "paid" && !!p.paid_on;
  return (
    <article className="payment-detail">
      {back}
      <div className="receipt-total">
        <div>
          <small>{confirmed ? "Amount paid" : "Payment amount"}</small>
          <strong>{money(p.amount)}</strong>
        </div>
        <span className="status">
          {confirmed && <CircleCheck size={18} />}
          {p.status}
        </span>
      </div>
      <h3>{p.plan_name}</h3>
      <dl>
        <div>
          <dt>Policy ID</dt>
          <dd>{p.policy_id}</dd>
        </div>
        <div>
          <dt>Installment</dt>
          <dd>{p.installment_no}</dd>
        </div>
        {p.paid_on && (
          <div>
            <dt>Payment date</dt>
            <dd>{date(p.paid_on)}</dd>
          </div>
        )}
        <div>
          <dt>Ledger reference</dt>
          <dd>{p.id}</dd>
        </div>
      </dl>
      {confirmed ? (
        <DocumentDownload kind="receipt" id={p.id} />
      ) : (
        <p>
          {p.status === "pending"
            ? "Awaiting confirmation. Please don’t pay again. "
            : ""}
          Receipts are available only for confirmed payments.
        </p>
      )}
      <div className="receipt-links">
        <Link href={"/installments#" + p.policy_id}>View installments</Link>
        {support}
      </div>
    </article>
  );
}
