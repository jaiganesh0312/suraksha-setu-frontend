import Link from "next/link";
export default function Missing() {
  return (
    <main className="workspace">
      <article>
        <h1>Page not found</h1>
        <p>Check the address or return to SurakshaSetu.</p>
        <Link href="/" className="primary">
          Go home
        </Link>
      </article>
    </main>
  );
}
