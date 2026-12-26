import { useEffect, useState } from "react";
import { money, request } from "./api";
import Pay from "./Pay";
import Link from "next/link";
import plans from "./plans.json";

const frequencies = [
  { id: "annual", label: "Annual", count: 1, rate: 11000 },
  { id: "half_yearly", label: "Half-yearly", count: 2, rate: 5750 },
  { id: "quarterly", label: "Quarterly", count: 4, rate: 2900 },
  { id: "monthly", label: "Monthly", count: 12, rate: 1000 },
];
type Existing = {
  plan_id: string;
  plan_name: string;
  status: string;
  end_date: string;
  start_date: string;
};
function dueDates(count: number) {
  const start = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const [year, month, day] = start.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const m = month - 1 + (i * 12) / count;
    return new Date(
      year,
      m,
      Math.min(day, new Date(year, m + 1, 0).getDate()),
    ).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  });
}
export function Plans({
  ask,
  signed,
}: {
  signed: boolean;
  ask: (text: string) => void;
}) {
  const [age, setAge] = useState("");
  const [billing, setBilling] = useState(frequencies[0]);
  const [owned, setOwned] = useState<Existing[]>();
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!signed) return;
    let active = true;
    request("me/policy", "session")
      .then(({ policies }: { policies: Existing[] }) => {
        if (!active) return;
        const today = new Intl.DateTimeFormat("sv-SE", {
          timeZone: "Asia/Kolkata",
        }).format(new Date());
        setOwned(
          policies.filter((p) => p.status === "active" && p.end_date >= today),
        );
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    request("me/checkout/pending", "session")
      .then(({ pending }: { pending: { plan: string }[] }) => {
        if (active) setPending(pending.map((p) => p.plan));
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [signed]);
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
      {signed && owned?.length ? (
        <p className="existing">
          Current cover ·{" "}
          <Link href="/policies">
            {[...new Set(owned.map((p) => p.plan_name))].join(", ")}
          </Link>
          . You can choose a different plan.
        </p>
      ) : null}
      {error && <p role="alert">{error}</p>}
      <div className="quote-inputs">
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
        <fieldset>
          <legend>Payment frequency</legend>
          <div>
            {frequencies.map((f) => (
              <button
                type="button"
                aria-pressed={billing.id === f.id}
                key={f.id}
                onClick={() => setBilling(f)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      {age && !valid && <p>Enter a whole number from 1 to 120.</p>}
      <div className="matrix">
        {plans.map((p) => {
          const eligible = valid && years >= p.min_age && years <= p.max_age;
          const premium = Math.round(p.base * factor);
          const payment = Math.round((premium * billing.rate) / 11000);
          const total = payment * billing.count;
          const current = owned?.find((x) => x.plan_id === p.id);
          return (
            <article key={p.id} id={p.id}>
              <h3>{p.name}</h3>
              <h2>
                {!valid
                  ? money(payment)
                  : eligible
                    ? money(payment)
                    : "Ineligible"}
              </h2>
              <p>
                {!valid
                  ? "Base payment before age adjustment"
                  : eligible
                    ? billing.label + " payment at age " + years
                    : "Outside the entry age"}
              </p>
              {(!valid || eligible) && (
                <div className="total">
                  <strong>{money(total)} per year</strong>
                  <p>
                    {billing.count === 1
                      ? "One payment"
                      : billing.count +
                        " payments · " +
                        money(total - premium) +
                        " extra per year"}{" "}
                    · §11
                  </p>
                  {eligible && billing.count > 1 && (
                    <details>
                      <summary>Preview schedule</summary>
                      <p>
                        Estimated if activated today. Pay the first installment
                        now and the rest manually.
                      </p>
                      {dueDates(billing.count).map((d) => (
                        <div key={d}>
                          {d}
                          <b>{money(payment)}</b>
                        </div>
                      ))}
                    </details>
                  )}
                </div>
              )}
              <dl>
                {Object.entries({
                  "Entry age · §2": p.min_age + "–" + p.max_age,
                  "Annual cover · §3": money(p.si),
                  "Room rent · §4.1": p.room,
                  "Ambulance · §4.3": money(p.ambulance),
                  "Pre-existing conditions · §5": p.ped + " months",
                  "Co-payment · §6": p.copay + "%",
                }).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <button
                className="link"
                onClick={() =>
                  ask("What is the room rent limit for " + p.name + "?")
                }
              >
                Ask about {p.name}
              </button>
              {!signed && (!valid || eligible) ? (
                <Link className="primary" href="/register">
                  Register to buy
                </Link>
              ) : signed && current ? (
                <Link className="link" href="/policies">
                  Already covered · View policy
                </Link>
              ) : signed && pending.includes(p.name) ? (
                <Link className="link" href="/payments">
                  Payment received · Check status
                </Link>
              ) : signed && eligible && owned ? (
                <Pay
                  key={billing.id + years}
                  order={{ plan: p.id, age: years, frequency: billing.id }}
                  amount={payment}
                />
              ) : null}
            </article>
          );
        })}
      </div>
      <p className="source">
        Section references apply to each plan’s v1.0 policy wording.
      </p>
    </section>
  );
}
