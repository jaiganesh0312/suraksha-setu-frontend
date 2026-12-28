"use client";
import { useMemberRecords } from "./memberRecords";
import { useSession, SessionStatus } from "./Shell";

import Pay from "./Pay";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  FileHeart,
  Headphones,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  UserRound,
  ChevronDown,
} from "lucide-react";
import Loader from "./Loader";

import { request, money, Expired, signInAgain } from "./api";

type Ticket = {
  id: string;
  summary: string;
  topic?: string;
  description?: string;
  reference?: string;
  status: string;
  created_at: string;
};
function ticketLabel(id: string) {
  return id.length > 16 ? "TKT…" + id.slice(-10) : id;
}
export type Member = {
  member: { name: string; phone: string | null; city: string; email: string };
  tickets: Ticket[];
};
const sections = [
  ["dashboard", "Overview", LayoutDashboard],
  ["policies", "Policies", ShieldCheck],
  ["claims", "Claims", FileHeart],
  ["installments", "Installments", CalendarDays],
  ["payments", "Payments", Receipt],
  ["support", "Support", Headphones],
  ["profile", "Profile", UserRound],
] as const;
function date(day: string) {
  return day
    ? new Date(day.slice(0, 10) + "T12:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
}
function Table({
  columns,
  rows,
  ids,
  limit = 10,
}: {
  columns: string[];
  ids?: string[];
  limit?: number;
  rows: (React.ReactNode[] | (() => React.ReactNode[]))[];
}) {
  const [index, move] = useState(0);
  const last = Math.max(0, Math.ceil(rows.length / limit) - 1);
  const current = Math.min(index, last);
  const offset = current * limit;
  const opened = useRef("");
  useEffect(() => {
    if (!ids) return;
    const reference = location.hash.slice(1);
    const target = ids.indexOf(reference);
    if (target < 0 || opened.current === reference) return;
    const frame = requestAnimationFrame(() => {
      const destination = Math.floor(target / limit);
      if (destination !== current) {
        move(destination);
        return;
      }
      const element = document.getElementById(reference);
      if (element instanceof HTMLDetailsElement) {
        opened.current = reference;
        element.open = true;
        element.scrollIntoView({ block: "center" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [ids, limit, current]);
  return rows.length ? (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(offset, offset + limit).map((row, i) => (
              <tr key={offset + i}>
                {(typeof row === "function" ? row() : row).map((v, j) => (
                  <td key={j} data-label={columns[j]}>
                    {columns[j] === "Status" ? (
                      <strong className="status">{v}</strong>
                    ) : (
                      v
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {last > 0 && (
        <div className="pagination">
          <button disabled={!current} onClick={() => move(current - 1)}>
            Previous
          </button>
          <span aria-live="polite">
            {offset + 1}–{Math.min(rows.length, offset + limit)} of{" "}
            {rows.length}
          </span>
          <button disabled={current === last} onClick={() => move(current + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  ) : (
    <p>
      No{" "}
      {columns.includes("Claim")
        ? "claims on file"
        : columns.includes("Topic")
          ? "support requests yet"
          : columns.includes("Plan")
            ? "policies yet"
            : "payment records yet"}
      .
    </p>
  );
}
export default function Portal({ page }: { page: string }) {
  const { profile } = useSession();
  const {
    data,
    errors,
    errorText,
    retry,
    refreshStatus,
    refreshPayments,
    nextPages,
  } = useMemberRecords(page, !!profile);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [topic, setTopic] = useState("claim");
  const [record, setRecord] = useState("");
  const [description, describe] = useState("");
  const [submitted, setSubmitted] = useState<Ticket>();
  useEffect(() => {
    if (page !== "support") return;
    const saved = sessionStorage.getItem("supportRecord");
    if (!saved) return;
    const frame = requestAnimationFrame(() => {
      const context = JSON.parse(saved);
      setTopic(context.topic);
      setRecord(context.reference);
      sessionStorage.removeItem("supportRecord");
    });
    return () => cancelAnimationFrame(frame);
  }, [page]);
  const [menu, toggle] = useState(false);
  useEffect(() => () => toggle(false), []);
  const [receipt, setReceipt] = useState<{
    reference: string;
    policy: string;
    number: number;
    amount: number;
  }>();
  // Member records arrive after routing, so native fragment scrolling may run too early.
  const workspace = useRef<HTMLElement>(null);
  const located = useRef("");
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!id || located.current === id) return;
    const element = document.getElementById(id);
    if (!element || !workspace.current?.contains(element)) return;
    located.current = id;
    if (element instanceof HTMLDetailsElement) element.open = true;
    element.scrollIntoView({ block: "center" });
  }, [data]);
  const overview = page === "dashboard";
  useEffect(() => {
    if (profile === null) signInAgain();
  }, [profile]);
  if (!profile) return <SessionStatus />;
  const { member } = profile;
  const tickets = data.tickets ?? profile.tickets;
  const { policies, claims, summaries, payments } = data;
  const label = (id: string) => {
    const policy = policies?.find((p) => p.id === id);
    return policy ? policy.plan_name + " · " + id.slice(-6) : id;
  };
  function help(topic: string, reference: string, title: string) {
    return (
      <Link
        href="/support"
        onClick={() =>
          sessionStorage.setItem(
            "supportRecord",
            JSON.stringify({ topic, reference }),
          )
        }
      >
        {title}
      </Link>
    );
  }
  const records = new Map<string, string>();
  if (topic === "claim")
    claims?.forEach((c) =>
      records.set(c.id, c.id + " · " + label(c.policy_id)),
    );
  else policies?.forEach((p) => records.set(p.id, label(p.id)));
  if (topic === "installment") {
    payments?.forEach((p) =>
      records.set(
        p.id,
        label(p.policy_id) +
          " · " +
          money(p.amount) +
          " · " +
          date(p.paid_on) +
          " · " +
          p.id.slice(-6),
      ),
    );
    data.reviews?.forEach((r) =>
      records.set(r.reference, "Review · " + r.payment_id),
    );
    data.pending?.forEach((p) =>
      records.set(
        p.reference,
        "Processing · " + money(p.amount) + " · " + p.reference.slice(-6),
      ),
    );
  }
  const ordered = summaries
    ?.slice()
    .sort(
      (a, b) =>
        Number(!!b.due_now) - Number(!!a.due_now) ||
        Number(!!b.outstanding) - Number(!!a.outstanding) ||
        (a.next_due_date || "").localeCompare(b.next_due_date || ""),
    );

  return (
    <main ref={workspace} className="wide workspace">
      <aside>
        <button
          className="menu"
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          Member menu <ChevronDown />
        </button>
        <div className="side" data-open={menu}>
          <small>Member area</small>
          {sections.map(([id, label, Icon]) => (
            <Link
              key={id}
              aria-current={id === page ? "page" : undefined}
              onClick={() => toggle(false)}
              href={"/" + id}
            >
              <Icon />
              {label}
            </Link>
          ))}
        </div>
      </aside>
      <section>
        <div className="heading">
          <h2>
            {overview
              ? "Welcome" +
                (member.name ? ", " + member.name.split(" ")[0] : "")
              : sections.find(([id]) => id === page)?.[1]}
          </h2>
          <Link href="/chat">Ask Setu</Link>
        </div>
        {!!data.unavailable?.length && (
          <p role="status">
            Some earlier orders couldn’t be checked. If you’ve already paid,
            check the status before trying again.{" "}
            <button className="link" onClick={refreshStatus}>
              Check again
            </button>
          </p>
        )}
        {data.pending?.map((item, i) => (
          <article role="status" key={i}>
            <h3>
              {item.plan || label(item.policy)} · {money(item.amount)} received
              by Razorpay
            </h3>
            <p>
              {item.plan ? "Policy activation" : "Installment posting"} is in
              progress. Do not pay again. This status refreshes automatically.
            </p>
            <p>
              Reference {item.reference}{" "}
              {item.paid_at &&
                " · " + new Date(item.paid_at * 1000).toLocaleString("en-IN")}
            </p>
            {item.ticket && (
              <p>
                Confirmation is delayed. Support request{" "}
                <Link href="/support">{ticketLabel(item.ticket)}</Link> is open.
                No further payment is needed.
              </p>
            )}
            {!item.ticket && page !== "support" && (
              <p>
                {help(
                  "installment",
                  item.reference,
                  "Get help with this payment",
                )}
              </p>
            )}
            <button className="link" onClick={refreshStatus}>
              Refresh status
            </button>
          </article>
        ))}
        {errors.length > 0 && (
          <p role="alert">
            Couldn’t load {errorText}. <button onClick={retry}>Retry</button>
          </p>
        )}
        {(overview || page === "policies") && (
          <>
            {!policies && !errors.includes("policies") && (
              <Loader label="Loading policies…" />
            )}
            {policies?.length === 0 && !data.pending?.length && (
              <article>
                <h3>Find your first policy</h3>
                <p>
                  Check entry ages and compare annual premiums for all three
                  plans.
                </p>
                <Link className="primary" href="/plans">
                  Compare plans
                </Link>
              </article>
            )}
            {policies?.map((p) => {
              const bill = summaries?.find((s) => s.policy_id === p.id);
              return (
                <div className="cover" id={p.id} key={p.id}>
                  <section>
                    <small>
                      {p.status} · Policy ending {p.id.slice(-6)}
                    </small>
                    <h2>{p.plan_name}</h2>
                    <details>
                      <summary>Policy reference</summary>
                      {p.id}
                    </details>
                    {p.status === "active" &&
                      policies.some(
                        (other) =>
                          other.id !== p.id &&
                          other.plan_name === p.plan_name &&
                          other.status === "active" &&
                          other.start_date <= p.end_date &&
                          p.start_date <= other.end_date,
                      ) && (
                        <p>
                          This plan overlaps another policy in your account.{" "}
                          {help("policy", p.id, "Request a review")}
                        </p>
                      )}
                    <div className="facts">
                      <span>
                        Sum insured<b>{money(p.sum_insured)}</b>
                      </span>
                      <span>
                        Yearly total<b>{money(p.premium)}</b>
                      </span>
                    </div>
                    <p>
                      {date(p.start_date)} – {date(p.end_date)} · v
                      {p.wording_version}
                    </p>
                  </section>
                  <div>
                    <small>{p.frequency.replace("_", " ")} billing</small>
                    {overview && bill && bill.outstanding === 0 ? (
                      <>
                        <h3>Paid in full</h3>
                        <p>
                          {bill.total_installments === 1
                            ? "Annual premium received."
                            : "All " +
                              bill.total_installments +
                              " installments received."}
                        </p>
                        <Link href="/payments">Payment history</Link>
                      </>
                    ) : overview && bill ? (
                      <>
                        <h3>{money(bill.due_now)} due now</h3>
                        <p>
                          {bill.overdue
                            ? money(bill.overdue) + " overdue"
                            : bill.next_due_date
                              ? "Next · " +
                                money(bill.next_amount) +
                                " on " +
                                date(bill.next_due_date)
                              : money(bill.outstanding) + " outstanding"}
                        </p>
                        <progress
                          aria-label="Installments paid"
                          value={bill.paid_installments}
                          max={bill.total_installments}
                        />
                        <p>
                          {bill.paid_installments} of {bill.total_installments}{" "}
                          installments paid
                        </p>
                      </>
                    ) : (
                      <p>
                        Review due dates, payments and outstanding balances.
                      </p>
                    )}
                    {(!overview || bill?.outstanding !== 0) && (
                      <Link href={"/installments#" + p.id}>
                        {bill?.due_now ? "Review and pay" : "View installments"}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}
        {!overview &&
          ["claims", "installments", "payments"].includes(page) &&
          !errors.length &&
          !Object.keys(data).some(
            (key) => key !== "pending" && key !== "policies",
          ) && <Loader label="Loading records…" />}
        {(overview || page === "claims") && claims && (
          <article>
            <h3>Claims</h3>
            <Table
              columns={[
                "Claim",
                "Policy",
                "Admission",
                "Billed",
                "Approved",
                "Status",
                "Note",
              ]}
              limit={overview ? 5 : 10}
              rows={claims.map((c) => () => [
                c.id,
                <Link key={c.id} href={"/policies#" + c.policy_id}>
                  {label(c.policy_id)}
                </Link>,
                date(c.admitted_on),
                money(c.billed),
                c.approved == null ? "—" : money(c.approved),
                c.status,
                c.note || "—",
              ])}
            />
          </article>
        )}
        {page === "installments" && summaries?.length === 0 && (
          <p>No installments yet.</p>
        )}
        {page === "installments" &&
          ordered?.map((s, index) => {
            const policy = policies?.find((p) => p.id === s.policy_id);
            const next = s.installments.find((i) => i.balance > 0);
            return (
              <article id={s.policy_id} key={s.policy_id}>
                {!s.outstanding &&
                  (!index || ordered[index - 1].outstanding > 0) && (
                    <h2>Completed schedules</h2>
                  )}
                {index === 0 && s.outstanding > 0 && <h2>Open schedules</h2>}
                <h3>
                  {policy?.plan_name || "Policy"} ·{" "}
                  {s.frequency.replace("_", " ")} ·{" "}
                  {s.outstanding
                    ? s.paid_installments +
                      " of " +
                      s.total_installments +
                      " paid"
                    : "Paid in full"}
                </h3>
                <details>
                  <summary>
                    Policy ending {s.policy_id.slice(-6)}{" "}
                    {policy &&
                      " · " +
                        date(policy.start_date) +
                        " – " +
                        date(policy.end_date)}
                  </summary>
                  <Link href={"/policies#" + s.policy_id}>View policy</Link>
                  <p>{s.policy_id}</p>
                </details>
                {s.outstanding > 0 && (
                  <>
                    <progress
                      aria-label="Installments paid"
                      max={s.total_installments}
                      value={s.paid_installments}
                    />
                    <p>
                      {s.remaining_installments} remaining ·{" "}
                      {money(s.outstanding)} outstanding
                    </p>
                    <p>
                      {money(s.due_now)} due now · {money(s.overdue)} overdue
                    </p>
                  </>
                )}
                {s.next_due_date && (
                  <p>
                    Next scheduled payment · {money(s.next_amount)} on{" "}
                    {date(s.next_due_date)}
                  </p>
                )}
                {receipt?.policy === s.policy_id &&
                  s.installments.some(
                    (i) => i.number === receipt.number && i.balance === 0,
                  ) && (
                    <p role="status">
                      Payment confirmed · {money(receipt.amount)} for
                      installment {receipt.number}.{" "}
                      <Link href={"/payments#" + receipt.reference}>
                        View receipt
                      </Link>
                    </p>
                  )}
                {next && errors.includes("pending") && (
                  <p role="alert">
                    Payment is paused until we can check for a previous payment.{" "}
                    <button className="link" onClick={refreshStatus}>
                      Retry status check
                    </button>
                  </p>
                )}
                {next && !data.pending && !errors.includes("pending") && (
                  <p>Checking for previous payments…</p>
                )}
                {next &&
                  !errors.includes("installments") &&
                  data.pending &&
                  !errors.includes("pending") &&
                  !data.pending.some((item) => item.policy === s.policy_id) && (
                    <Pay
                      key={next.number}
                      installment={{
                        number: next.number,
                        due: date(next.due_date),
                        advance: s.due_now === 0,
                      }}
                      order={{
                        policy: s.policy_id,
                        installment: next.number,
                        balance: next.balance,
                        advance: s.due_now === 0,
                      }}
                      amount={next.balance}
                      onPending={refreshPayments}
                      onRefresh={refreshPayments}
                      onPaid={(reference) => {
                        setReceipt({
                          reference,
                          policy: s.policy_id,
                          number: next.number,
                          amount: next.balance,
                        });
                        refreshPayments();
                      }}
                    />
                  )}
                <Table
                  columns={[
                    "No.",
                    "Due date",
                    "Amount",
                    "Paid",
                    "Balance",
                    "Status",
                  ]}
                  limit={12}
                  rows={s.installments.map((i) => [
                    i.number,
                    date(i.due_date),
                    money(i.amount),
                    money(i.paid),
                    money(i.balance),
                    i.overdue ? "Overdue" : i.status,
                  ])}
                />
              </article>
            );
          })}
        {(overview || page === "payments") &&
          data.reviews?.map((r) => (
            <article key={r.payment_id} id={"review-" + r.reference}>
              <h3>
                {r.plan || label(r.policy)} ·{" "}
                {r.currency === "INR"
                  ? money(r.amount_minor / 100)
                  : r.currency + " " + r.amount_minor + " minor units"}{" "}
                · {r.status === "review" ? "Payment under review" : "Refunded"}
              </h3>
              <p>
                {r.reason}. This payment wasn’t applied to your policy.
                {r.status === "review" &&
                  " Please don’t pay again. Support will check whether a refund is needed."}
              </p>
              <p>
                Recorded {date(r.received_at)} · Payment {r.payment_id}
              </p>
              <p>Order reference {r.reference}</p>
              {r.ticket_id && (
                <Link href="/support">
                  Support request {ticketLabel(r.ticket_id)}
                </Link>
              )}
            </article>
          ))}
        {(overview || page === "payments") && payments && (
          <article>
            <h3>Payment history</h3>
            <Table
              columns={[
                "Date",
                "Policy",
                "Installment",
                "Amount",
                "Status",
                "Reference",
              ]}
              limit={overview ? 5 : 10}
              ids={payments.map((p) => p.id)}
              rows={payments.map((p) => () => [
                date(p.paid_on),
                <Link key={p.id} href={"/installments#" + p.policy_id}>
                  {label(p.policy_id)}
                </Link>,
                p.installment_no,
                money(p.amount),
                p.status,
                <details key={p.id} id={p.id}>
                  <summary>Details · {p.id.slice(-6)}</summary>
                  <p>{p.id}</p>
                  {help("installment", p.id, "Get payment help")}
                </details>,
              ])}
            />
          </article>
        )}
        {page === "profile" && (
          <article>
            <h3>My policies</h3>
            {policies && (
              <Table
                columns={["Plan", "Status", "Cover", "End date"]}
                rows={policies.map((p) => [
                  p.plan_name,
                  p.status,
                  money(p.sum_insured),
                  date(p.end_date),
                ])}
              />
            )}
            <Link href="/policies">View policy details</Link>
            <h3>Personal details</h3>
            <dl>
              {Object.entries({
                "Full name": member.name,
                Phone: member.phone,
                Email: member.email,
                City: member.city,
              }).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value || "Not provided"}</dd>
                </div>
              ))}
            </dl>
            <h3>Account access</h3>
            <p>
              Sign in with a one-time email code. Demo addresses use a fixed
              code. Sessions expire after one hour.
            </p>
            <Link href="/support">Contact support</Link>
          </article>
        )}
        {page === "support" && (
          <article>
            <h3>Open a support ticket</h3>
            <p>
              Choose a related record if available. Repeating an identical open
              request returns its reference.
            </p>
            <label>
              What do you need help with?
              <select
                value={topic}
                onChange={(e) => {
                  setTopic(e.target.value);
                  setRecord("");
                }}
              >
                <option value="claim">Claim status</option>
                <option value="policy">Policy wording</option>
                <option value="installment">Premium payments</option>
              </select>
            </label>
            <label>
              Related record
              <select
                value={record}
                onChange={(e) => setRecord(e.target.value)}
              >
                <option value="">General question</option>
                {record && !records.has(record) && (
                  <option value={record}>{record}</option>
                )}
                {Array.from(records, ([id, text]) => (
                  <option value={id} key={id}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Describe the issue
              <textarea
                className="support-note"
                maxLength={500}
                value={description}
                onChange={(e) => describe(e.target.value)}
              />
            </label>
            <p>Leave out passwords, OTPs, card numbers and medical details.</p>
            <button
              disabled={busy || !description.trim()}
              className="primary"
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const r = await request("me/tickets", "session", {
                    topic,
                    reference: record,
                    description: description.trim(),
                  });
                  setSubmitted(r.ticket);
                  describe("");
                } catch (e) {
                  if (e instanceof Expired) {
                    sessionStorage.setItem(
                      "supportRecord",
                      JSON.stringify({ topic, reference: record }),
                    );
                    signInAgain();
                  }
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? <Loader compact label="Submitting…" /> : "Open ticket"}
            </button>
            <p role="alert">{error}</p>
            {submitted && <p role="status">Open request · {submitted.id}</p>}
            <h3>Ticket history</h3>
            <Table
              columns={["Reference", "Opened", "Topic", "Status", "Details"]}
              rows={(submitted
                ? [submitted, ...tickets.filter((t) => t.id !== submitted.id)]
                : tickets
              ).map((t) => [
                ticketLabel(t.id),
                date(t.created_at),
                t.topic || t.summary,
                t.status,
                <details key={t.id}>
                  <summary>View request</summary>
                  {t.description && <p>{t.description}</p>}
                  {t.reference && <p>Related record · {t.reference}</p>}
                  <p>Full reference · {t.id}</p>
                </details>,
              ])}
            />
          </article>
        )}
        {nextPages.map(({ label, load }) => (
          <button key={label} className="link" type="button" onClick={load}>
            Load more {label}
          </button>
        ))}
      </section>
    </main>
  );
}
