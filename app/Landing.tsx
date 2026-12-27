"use client";
import Link from "next/link";
import { money } from "./api";
import Bridge from "./Bridge";
import { useCatalog } from "./catalog";
export default function Landing() {
  const { plans, status } = useCatalog();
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
            hospital bill across our health insurance plans.
          </p>
          <Link className="primary" href="/plans">
            Compare plans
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
        {status}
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
              From<b>{money(p.prices[p.min_age].annual)} / year</b>
            </span>
            <span aria-hidden>→</span>
          </Link>
        ))}
      </div>
      <p className="source">
        Published health insurance policy wordings · Policy Schedule &amp;
        Benefits
      </p>
    </main>
  );
}
