import { annualPremium, returnDestination, signInAgain } from "./api";
import Pay from "./Pay";
import { useEffect, useRef, useState } from "react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { REGEXP_ONLY_DIGITS } from "input-otp";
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
import Bridge from "./Bridge";
import { request, money, Expired } from "./api";
import plans from "./plans.json";

export function Landing({ signed }: { signed: boolean }) {
  return (
    <main className="wide landing">
      <section className="hero">
        <div>
          <small>Health insurance for one adult</small>
          <h1>
            What does your
            <br />
            <em>plan cover?</em>
          </h1>
          <p>
            Compare room rent limits, waiting periods and your share of a
            hospital bill across three Setu plans.
          </p>
          <Link className="primary" href={signed ? "/dashboard" : "/plans"}>
            {signed ? "View my dashboard" : "Compare plans"}
          </Link>
          <Link href="/chat">Ask about coverage</Link>
        </div>
        <div className="vista">
          <Bridge />
        </div>
      </section>
      <div className="heading">
        <h2>Choose your cover</h2>
        <Link href="/plans">Check your premium</Link>
      </div>
      <div className="directory">
        {plans.map((p) => (
          <Link key={p.id} href={"/plans#" + p.id}>
            <h3>{p.name}</h3>
            <span>
              Entry age
              <b>
                {p.min_age}–{p.max_age}
              </b>
            </span>
            <span>
              Annual cover<b>{money(p.si)}</b>
            </span>
            <span>
              From<b>{money(annualPremium(p.base, p.min_age))} / year</b>
            </span>
            <span aria-hidden>→</span>
          </Link>
        ))}
      </div>
      <p className="source">
        Setu Basic, Family and Senior · Policy wordings v1.0 §§2–3
      </p>
    </main>
  );
}
export function Access({ register }: { register: boolean }) {
  const [sent, setSent] = useState(false),
    [email, setEmail] = useState(""),
    [demo, setDemo] = useState(""),
    [notice, setNotice] = useState(""),
    [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(resend = false) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!sent || resend) {
        const result = await request("auth/email/otp", "", { email });
        setDemo(result.demo_code || "");
        setSent(true);
        setCode("");
        if (resend && !result.demo_code) setNotice("A new code has been sent.");
      } else {
        await request("auth/email/access", "", {
          email,
          name,
          code,
          mode: register ? "register" : "login",
        });
        location.replace(returnDestination());
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="access">
      <section>
        <small>SurakshaSetu</small>
        <h2>
          Manage your
          <br />
          <em>health cover.</em>
        </h2>
        <Bridge />
        <p>
          Review your benefits, see when your next payment is due and track
          claims from your dashboard.
        </p>
      </section>
      <form
        key={sent ? "code" : "details"}
        className={sent ? "verification" : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <small>
          Step {sent ? "2" : "1"} of 2 ·{" "}
          {sent ? "Verification" : "Your details"}
        </small>
        <h2>
          {sent
            ? "Verify your email"
            : register
              ? "Create your account"
              : "Sign in"}
        </h2>
        <p>
          {sent
            ? "Use the six-digit code for " +
              email +
              ". It expires in five minutes."
            : "Use your email for a one-time code, or try user4@example.com for a demo."}
        </p>
        {register && !sent && (
          <label>
            Full name
            <Input
              required
              maxLength={80}
              pattern=".*\S.*"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {sent ? (
          <>
            <label htmlFor="code">One-time code</label>
            <InputOTP
              id="code"
              autoFocus
              required
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={setCode}
              containerClassName="otp-control"
              pasteTransformer={(text) => text.replace(/[^0-9]/g, "")}
            >
              <InputOTPGroup>
                {Array.from({ length: 6 }, (_, i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <div className="otp-actions">
              {demo ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setCode(demo);
                    setError("");
                  }}
                >
                  Use demo code {demo}
                </Button>
              ) : (
                <Button
                  variant="link"
                  type="button"
                  disabled={busy}
                  onClick={() => submit(true)}
                >
                  Resend code
                </Button>
              )}
              <Button
                type="button"
                variant="link"
                disabled={busy}
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setError("");
                  setNotice("");
                }}
              >
                Change email
              </Button>
            </div>
          </>
        ) : (
          <label>
            Email address
            <Input
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        <Button
          type="submit"
          className="primary"
          disabled={busy || (sent && code.length !== 6)}
        >
          {busy ? (
            <Loader compact label={sent ? "Verifying…" : "Requesting code…"} />
          ) : sent ? (
            register ? (
              "Verify and register"
            ) : (
              "Verify and sign in"
            )
          ) : (
            "Request code"
          )}
        </Button>
        <Button
          variant="link"
          type="button"
          onClick={(e) => {
            if (e.currentTarget.form?.reportValidity()) {
              setDemo("");
              setSent(true);
              setError("");
            }
          }}
          disabled={busy}
          hidden={sent || email.trim().toLowerCase().endsWith("@example.com")}
        >
          Already have a code?
        </Button>
        <p>
          <Link href={register ? "/login" : "/register"}>
            {register ? "Already registered? Sign in" : "New here? Register"}
          </Link>
        </p>
      </form>
    </main>
  );
}
type Ticket = {
  id: string;
  summary: string;
  status: string;
  created_at: string;
};
export type Member = {
  member: { name: string; phone: string | null; city: string; email: string };
  tickets: Ticket[];
};
type Records = {
  pending: {
    reference: string;
    paid_at?: number;
    plan: string | null;
    policy: string;
    amount: number;
  }[];
  policies: {
    id: string;
    plan_id: string;
    plan_name: string;
    status: string;
    start_date: string;
    end_date: string;
    sum_insured: number;
    premium: number;
    frequency: string;
    wording_version: string;
  }[];
  claims: {
    id: string;
    policy_id: string;
    billed: number;
    approved: number | null;
    status: string;
    admitted_on: string;
    note: string;
  }[];
  payments: {
    id: string;
    policy_id: string;
    amount: number;
    status: string;
    paid_on: string;
    installment_no: number;
  }[];
  summaries: {
    frequency: string;
    policy_id: string;
    paid_installments: number;
    total_installments: number;
    remaining_installments: number;
    outstanding: number;
    due_now: number;
    overdue: number;
    next_due_date: string;
    next_amount: number;
    installments: {
      number: number;
      due_date: string;
      amount: number;
      paid: number;
      balance: number;
      status: string;
      overdue: boolean;
    }[];
  }[];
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
}: {
  columns: string[];
  rows: React.ReactNode[][];
}) {
  return rows.length ? (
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
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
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
export function Portal({
  page,
  profile,
  failure,
}: {
  page: string;
  profile?: Member | null;
  failure: string;
}) {
  const [data, setData] = useState<Partial<Records>>({}),
    [errors, setErrors] = useState<string[]>([]),
    [error, setError] = useState(""),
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
  const [revision, setRevision] = useState(0);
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
  const waiting = !!data.pending?.length;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setRevision((n) => n + 1), 15000);
    return () => window.clearInterval(timer);
  }, [waiting]);
  useEffect(() => {
    if (profile === null) {
      signInAgain();
      return;
    }
    if (!profile) return;
    let active = true;
    for (const [id, path] of Object.entries({
      pending: "checkout/pending",
      policies: "policy",
      claims: "claims",
      installments: "payments/summary",
      payments: "payments/history",
    })) {
      if (
        id === "pending" &&
        !overview &&
        ![
          "support",
          "profile",
          "payments",
          "policies",
          "installments",
        ].includes(page)
      )
        continue;
      if (
        id !== "pending" &&
        !overview &&
        page !== id &&
        !(page === "support" && id !== "installments") &&
        !(
          ["profile", "payments", "claims", "installments"].includes(page) &&
          id === "policies"
        )
      )
        continue;
      request("me/" + path, "session")
        .then((r) => {
          if (!active) return;
          setData((d) => ({ ...d, ...r }));
          setErrors((old) =>
            old.includes(id) ? old.filter((item) => item !== id) : old,
          );
        })
        .catch((e) => {
          if (!active) return;
          if (e instanceof Expired) signInAgain();
          else setErrors((old) => (old.includes(id) ? old : [...old, id]));
        });
    }
    return () => {
      active = false;
    };
  }, [page, profile, overview, revision]);
  if (!profile)
    return (
      <main>
        {failure || <Loader label="Checking your session…" />}{" "}
        {failure && <button onClick={() => location.reload()}>Retry</button>}
      </main>
    );
  const { member, tickets } = profile;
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
            {page !== "support" && (
              <p>
                {help(
                  "installment",
                  item.reference,
                  "Get help with this payment",
                )}
              </p>
            )}
            <button className="link" onClick={() => setRevision((n) => n + 1)}>
              Refresh status
            </button>
          </article>
        ))}
        {errors.length > 0 && (
          <p role="alert">
            Couldn’t load {errors.join(", ")}.{" "}
            <button onClick={() => location.reload()}>Retry</button>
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
              rows={claims.map((c) => [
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
                {next &&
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
                      onPending={() => setRevision((n) => n + 1)}
                      onPaid={(reference) => {
                        setReceipt({
                          reference,
                          policy: s.policy_id,
                          number: next.number,
                          amount: next.balance,
                        });
                        setRevision((n) => n + 1);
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
              rows={payments.map((p) => [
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
              columns={["Reference", "Opened", "Topic", "Status"]}
              rows={(submitted
                ? [submitted, ...tickets.filter((t) => t.id !== submitted.id)]
                : tickets
              ).map((t) => [t.id, date(t.created_at), t.summary, t.status])}
            />
          </article>
        )}
      </section>
    </main>
  );
}
