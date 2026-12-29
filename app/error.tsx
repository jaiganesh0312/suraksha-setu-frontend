"use client";
import Link from "next/link";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="workspace">
      <article role="alert">
        <h1>We couldn’t load this page</h1>
        <p>Try again or return to the home page.</p>
        <button className="primary" onClick={retry}>
          Try again
        </button>{" "}
        <Link href="/">Home</Link>
      </article>
    </main>
  );
}
