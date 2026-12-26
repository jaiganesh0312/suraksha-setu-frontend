"use client";
import { useCatalog } from "./catalog";
import { useMemberRecords } from "./memberRecords";
import { useSession, SessionStatus } from "./Shell";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { money, resumeAfterLogin } from "./api";
import Pay from "./Pay";
import Link from "next/link";

const frequencies = [
  { id: "annual", label: "Annual", count: 1 },
  { id: "half_yearly", label: "Half-yearly", count: 2 },
  { id: "quarterly", label: "Quarterly", count: 4 },
  { id: "monthly", label: "Monthly", count: 12 },
];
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
export default function CatalogPage() {
  const { profile } = useSession();
  if (profile === undefined) return <SessionStatus />;
  return (
    <main className="catalog">
      <Plans signed={!!profile} member={profile?.member.name} />
    </main>
  );
}
function Plans({ signed, member }: { signed: boolean; member?: string }) {
  const router = useRouter();
  const ask = (name: string) =>
    router.push("/chat?plan=" + encodeURIComponent(name));
  const { plans, status, retry: reloadPricing } = useCatalog();
  const { data, errorText, retry, refreshPayments } = useMemberRecords(
    "plans",
    signed,
  );
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const owned = data.policies?.filter(
    (p) => p.status === "active" && p.end_date >= today,
  );
  const pending = data.pending?.map((p) => p.plan) ?? [];
  const checked = !!data.pending && !errorText;
  const error = errorText && "We couldn’t verify " + errorText + ".";
  const [age, setAge] = useState("");
  const [billing, setBilling] = useState(frequencies[0]);
  const review = useSearchParams().get("review");
  const [paid, setPaid] = useState<{ name: string; reference: string }>();
  useEffect(() => {
    if (!review) return;
    const raw = sessionStorage.getItem("quote");
    const saved = raw && JSON.parse(raw);
    if (!saved || saved.plan !== review || Date.now() - saved.time > 1800000) {
      history.replaceState(null, "", "/plans");
      return;
    }
    const frame = requestAnimationFrame(() => {
      setAge(saved.age);
      setBilling(
        frequencies.find((f) => f.id === saved.billing) ?? frequencies[0],
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [review]);
  function save(plan: string) {
    sessionStorage.setItem(
      "quote",
      JSON.stringify({
        age,
        billing: billing.id,
        plan,
        time: new Date().getTime(),
      }),
    );
  }
  function choose(plan: string) {
    if (plan) {
      save(plan);
      history.pushState(null, "", "/plans?review=" + plan);
    } else history.replaceState(null, "", "/plans");

    window.scrollTo(0, 0);
  }
  if (status) return <section>{status}</section>;
  const years = Number(age);
  const valid = Number.isInteger(years) && years > 0 && years <= 120;
  const selected = plans.find(
    (p) => p.id === review && valid && years >= p.min_age && years <= p.max_age,
  );
  if (paid)
    return (
      <section role="status">
        <h2>{paid.name} is active</h2>
        <p>Your first payment is confirmed.</p>
        <p>
          <Link href="/policies">View policy</Link> ·{" "}
          <Link href={"/payments#" + paid.reference}>View payment receipt</Link>{" "}
          · <Link href="/installments">View schedule</Link>
        </p>
        <button
          className="link"
          onClick={() => {
            choose("");
            setPaid(undefined);
          }}
        >
          Explore other plans
        </button>
      </section>
    );
  if (selected && signed) {
    const p = selected;
    const premium = p.prices[years].annual;
    const amount = p.prices[years][billing.id];
    const dates = dueDates(billing.count);
    const end = new Date(
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
        new Date(),
      ),
    );
    end.setUTCDate(end.getUTCDate() + 364);
    return (
      <section>
        <button className="link" onClick={() => choose("")}>
          Edit selection
        </button>
        <h2>Review {p.name}</h2>
        <p>
          {member} · One adult aged {years} · {money(p.si)} cover
        </p>
        <p>
          Estimated cover if activated today · {dates[0]} –{" "}
          {end.toLocaleDateString("en-IN", {
            dateStyle: "medium",
            timeZone: "Asia/Kolkata",
          })}
        </p>
        <h3>
          {money(amount)} today · {billing.label}
        </h3>
        <p>
          {billing.count} × {money(amount)} = {money(amount * billing.count)}{" "}
          for the year
          {billing.count > 1 &&
            " · " +
              money(amount * billing.count - premium) +
              " more than annual billing"}
        </p>
        {billing.count > 1 && (
          <details>
            <summary>Remaining manual payments</summary>
            {dates.slice(1).map((d) => (
              <p key={d}>
                {d} · {money(amount)}
              </p>
            ))}
          </details>
        )}
        <p>
          Billing frequency can change only at renewal. Pre-existing conditions
          have a {p.ped}-month wait. Co-payment is {p.copay}%. Room limit is{" "}
          {p.room}.
        </p>
        <details>
          <summary>Waiting periods and exclusions · §§4.5–7</summary>
          <p>
            Illnesses have a 30-day initial wait. Accidents are exempt.{" "}
            {p.maternity
              ? "Maternity is covered up to " +
                money(p.maternity) +
                " after 24 months."
              : "Maternity is excluded."}
          </p>
          <p>
            Cosmetic surgery and dental treatment are excluded unless needed
            after an accident. Other exclusions include self-inflicted injuries,
            adventure sports injuries, treatment outside India, spectacles,
            contact lenses and hearing aids.
          </p>
        </details>
        <p>
          <button className="link" onClick={() => ask(p.name)}>
            Ask about this plan
          </button>
        </p>
        {error ? (
          <p role="alert">
            {error} <button onClick={retry}>Retry</button>
          </p>
        ) : owned?.some((x) => x.plan_id === p.id) ? (
          <Link href={"/policies#" + owned.find((x) => x.plan_id === p.id)?.id}>
            Already covered · View policy
          </Link>
        ) : pending.includes(p.name) ? (
          <Link href="/payments">Payment received · Check progress</Link>
        ) : owned && checked ? (
          <Pay
            order={{ plan: p.id, age: years, frequency: billing.id }}
            amount={amount}
            onPending={refreshPayments}
            onRefresh={() => {
              refreshPayments();
              reloadPricing();
            }}
            onPaid={(reference) => {
              sessionStorage.removeItem("quote");

              setPaid({ name: p.name, reference });
              refreshPayments();
            }}
          />
        ) : (
          <p>Checking existing cover…</p>
        )}
      </section>
    );
  }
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
      {error && (
        <p role="alert">
          {error} <button onClick={retry}>Retry</button>
        </p>
      )}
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
      {valid && (
        <details>
          <summary>Compare eligible plans at age {years}</summary>
          {plans
            .filter((p) => years >= p.min_age && years <= p.max_age)
            .map((p) => (
              <p key={p.id}>
                <strong>{p.name}</strong> ·{" "}
                {money(p.prices[years][billing.id] * billing.count)} per year
                for {money(p.si)} cover · {p.copay}% co-payment · {p.ped} months
                for pre-existing conditions ·{" "}
                {p.maternity
                  ? money(p.maternity) + " maternity after 24 months"
                  : "No maternity cover"}
              </p>
            ))}
          <p>
            A lower co-payment reduces your share of an admissible claim.
            Compare the waiting period as well as the premium. §§3–6, 11
          </p>
        </details>
      )}
      <div className="matrix">
        {plans.map((p) => {
          const eligible = valid && years >= p.min_age && years <= p.max_age;
          const price = p.prices[eligible ? years : p.min_age];
          const premium = price.annual;
          const payment = price[billing.id];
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
                  ? "Lowest payment at age " + p.min_age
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
              <button className="link" onClick={() => ask(p.name)}>
                Ask about {p.name}
              </button>
              {signed && current ? (
                <Link className="link" href={"/policies#" + current.id}>
                  Already covered · View policy
                </Link>
              ) : signed && pending.includes(p.name) ? (
                <Link className="link" href="/payments">
                  Payment received · Check status
                </Link>
              ) : eligible && signed && owned && checked ? (
                <button className="primary" onClick={() => choose(p.id)}>
                  Review {p.name}
                </button>
              ) : eligible && !signed ? (
                <p>
                  {["register", "login"].map((path, i) => (
                    <Link
                      key={path}
                      className={i ? "link" : "primary"}
                      href={"/" + path}
                      onClick={() => {
                        save(p.id);
                        resumeAfterLogin("/plans?review=" + p.id);
                      }}
                    >
                      {i ? "Sign in" : "Register to buy"}
                    </Link>
                  ))}
                </p>
              ) : !valid ? (
                <button
                  className="link"
                  onClick={() =>
                    document
                      .querySelector<HTMLInputElement>(".quote-inputs input")
                      ?.focus()
                  }
                >
                  Enter age to continue
                </button>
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
