import { useState } from "react";
import { money } from "./api";
import { Pay } from "./Portal";
import Link from "next/link";
import plans from "./plans.json";

export function Plans({
  ask,
  signed,
}: {
  signed: boolean;
  ask: (text: string) => void;
}) {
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
      <div className="matrix">
        {plans.map((p) => {
          const eligible = valid && years >= p.min_age && years <= p.max_age;
          const premium = Math.round(p.base * factor);
          return (
            <article key={p.id} id={p.id}>
              <h3>{p.name}</h3>
              <h2>
                {!valid
                  ? money(p.base)
                  : eligible
                    ? money(premium)
                    : "Ineligible"}
              </h2>
              <p>
                {!valid
                  ? "Base annual premium"
                  : eligible
                    ? "Annual premium at age " + years
                    : "Outside the entry age"}
              </p>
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
              ) : signed && eligible ? (
                <Pay order={{ plan: p.id, age: years }} amount={premium} />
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
