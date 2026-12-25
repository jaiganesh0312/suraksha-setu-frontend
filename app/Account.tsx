import { useState, useEffect } from "react";
import { Expired, request, money } from "./api";
import plans from "./plans.json";

export function Plans({ ask }: { ask: (text: string) => void }) {
  const [age, setAge] = useState("");
  const years = Number(age);
  const valid = Number.isInteger(years) && years > 0 && years <= 120;
  const factor = years <= 35 ? 1 : years <= 50 ? 1.4 : years <= 60 ? 1.9 : 2.5;
  return (
    <section>
      <h2>Explore plans</h2>
      <p>
        Each plan covers one adult. Enter your age at the policy start date to
        check eligibility and yearly premiums.
      </p>
      <label>
        Age in completed years
        <input
          type="number"
          min="1"
          max="120"
          value={age}
          placeholder="e.g. 35"
          onChange={(e) => setAge(e.target.value)}
        />
      </label>
      {age && !valid && <p>Enter a whole number from 1 to 120.</p>}
      {plans.map((p) => (
        <article key={p.id}>
          <h3>{p.name}</h3>
          <p>
            {money(p.si)} cover · Ages {p.min_age}–{p.max_age} · v1.0 §§2–3
          </p>
          <strong>
            {!valid
              ? money(p.base) + " base premium"
              : years < p.min_age || years > p.max_age
                ? "Outside entry age range"
                : money(Math.round(p.base * factor)) + " per year"}
          </strong>
          <button
            className="link"
            onClick={() =>
              ask("What is the room rent limit for " + p.name + "?")
            }
          >
            Check room rent →
          </button>
        </article>
      ))}
    </section>
  );
}

export function Login({
  done,
}: {
  done: (token: string, seconds: number) => void;
}) {
  const [phone, setPhone] = useState(""),
    [sent, setSent] = useState(false),
    [code, setCode] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          if (sent) {
            const result = await request("auth/verify", "", { phone, code });
            done(result.access_token, result.expires_in);
          } else {
            await request("auth/otp", "", { phone });
            setSent(true);
          }
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>{sent ? "Verify your number" : "Sign in"}</h2>
      {sent ? (
        <>
          <p>
            Enter the six-digit code for {phone} from the backend mock inbox. It
            expires in five minutes.
          </p>
          <label>
            Verification code
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setError("");
              setCode("");
            }}
          >
            Back to phone number
          </button>
        </>
      ) : (
        <>
          <p>
            Access your policies, claims and payments. New numbers create a demo
            account after verification.
          </p>
          <label>
            Fictional phone number
            <input
              required
              placeholder="0000000004"
              inputMode="numeric"
              pattern="000[0-9]{7}"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <small>Use ten digits beginning with 000.</small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? "Please wait…" : sent ? "Verify and sign in" : "Request code"}
      </button>
    </form>
  );
}

const paths = {
  "My policy": ["policy", "policies"],
  Claims: ["claims", "claims"],
  Premiums: ["payments/summary", "summaries"],
  Transactions: ["payments/history", "payments"],
};
type Tab = keyof typeof paths;
type Row = Record<string, string | number | boolean | null | Row[]>;
const amounts =
  "sum_insured premium billed approved amount paid balance total_paid outstanding due_now overdue next_amount".split(
    " ",
  );
function Fields({ row }: { row: Row }) {
  return (
    <dl>
      {Object.entries(row).map(([key, v]) =>
        Array.isArray(v) ? (
          <div key={key}>
            <details>
              <summary>Installment schedule</summary>
              {v.map((item, i) => (
                <Fields row={item} key={i} />
              ))}
            </details>
          </div>
        ) : (
          <div key={key}>
            <dt>{key.replaceAll("_", " ")}</dt>
            <dd>
              {v == null
                ? "—"
                : typeof v === "boolean"
                  ? v
                    ? "Yes"
                    : "No"
                  : amounts.includes(key)
                    ? money(Number(v))
                    : v}
            </dd>
          </div>
        ),
      )}
    </dl>
  );
}
export function Account({
  token,
  logout,
  ask,
}: {
  token: string;
  logout: () => void;
  ask: (text: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("My policy");
  const [rows, setRows] = useState<Row[]>(),
    [error, setError] = useState("");
  const [reload, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    const [path, key] = paths[tab];
    request("me/" + path, token)
      .then((data) => {
        if (active) setRows(data[key]);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof Expired) logout();
        else setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [tab, token, logout, reload]);
  function change(next: Tab) {
    setRows(undefined);
    setError("");
    setTab(next);
    refresh((n) => n + 1);
  }
  return (
    <section>
      <h2>Your account</h2>
      <div className="tabs">
        {(Object.keys(paths) as Tab[]).map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => change(t)}>
            {t}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => change(tab)}>Retry</button>
        </p>
      ) : !rows ? (
        <p>Loading…</p>
      ) : rows.length ? (
        rows.map((row, i) => (
          <article key={i}>
            <Fields row={row} />
          </article>
        ))
      ) : (
        <p>No records found.</p>
      )}
      <button
        className="primary"
        onClick={() =>
          ask(
            "Raise a ticket for my " +
              (tab === "Claims"
                ? "claim"
                : tab === "My policy"
                  ? "policy"
                  : "installment"),
          )
        }
      >
        Open a support ticket
      </button>
    </section>
  );
}
