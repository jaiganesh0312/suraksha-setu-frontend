"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Columns2,
  CreditCard,
  FileHeart,
  Headphones,
  Layers,
  LockKeyhole,
  Palette,
  ShieldCheck,
  SquarePen,
  X,
} from "lucide-react";
import Bridge from "./Bridge";
import { Portal, Access, Landing, Member } from "./Portal";
import { Plans } from "./Account";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Expired, request } from "./api";

const themes = ["Evergreen", "Sandstone", "Forest", "Porcelain", "Graphite"];
const questions = [
  [
    Columns2,
    "Compare plans",
    "Compare Setu Basic, Setu Family and Setu Senior room rent limits.",
  ],
  [ShieldCheck, "Check coverage", "Does Setu Family cover maternity?"],
  [CreditCard, "Premium payments", "Can I pay my premium in installments?"],
  [FileHeart, "Track a claim", "What is the status of my claim?"],
] as const;
type Answer = {
  answer: string;
  status: string;
  branches: { status: string }[];
  citations: {
    plan_name: string;
    version: string;
    section: string;
    heading: string;
    excerpt: string;
  }[];
  rows: { plan_name: string; text: string; citation: string }[];
  ticket?: { id: string; status: string; summary: string };
};
type Turn = { message: string; result?: Answer; error?: string };
type Panel = "Plans" | "Account" | "Support" | "Login" | "Plan filter";
function Reply({
  result: r,
  login,
  support,
}: {
  result: Answer;
  login: () => void;
  support: () => void;
}) {
  return (
    <>
      <p>{r.answer}</p>
      {r.rows?.map((row, i) => (
        <article key={i}>
          <b>{row.plan_name}</b>
          <p>{row.text}</p>
          <small>{row.citation}</small>
        </article>
      ))}
      {r.citations?.map((c, i) => (
        <details key={i}>
          <summary>
            {c.plan_name} v{c.version} §{c.section} · {c.heading}
          </summary>
          <p>{c.excerpt}</p>
        </details>
      ))}
      {r.ticket && (
        <article>
          {r.ticket.summary} · {r.ticket.id} · {r.ticket.status}
        </article>
      )}
      {r.branches?.some((b) => b.status === "login") && (
        <button className="link" onClick={login}>
          Sign in to continue →
        </button>
      )}
      {r.status === "abstained" && !r.ticket && (
        <button className="link" onClick={support}>
          Contact support →
        </button>
      )}
    </>
  );
}

export default function Site({ page }: { page: string }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Member | null>();
  const [failure, fail] = useState("");
  useEffect(() => {
    request("me/profile", "session")
      .then(setProfile)
      .catch((e) => {
        if (e instanceof Expired) setProfile(null);
        else fail(e.message);
      });
  }, []);
  const token = profile ? "session" : "";
  const [preview, setPreview] = useState<number | null>(null);
  const [theme, setTheme] = useState(3),
    [panel, show] = useState<Panel | null>(null);
  const [draft, write] = useState(""),
    [plan, select] = useState("All plans");
  const [turns, setTurns] = useState<Turn[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const session = useRef(0);
  const busy =
    turns.length > 0 && !turns.at(-1)?.result && !turns.at(-1)?.error;
  const logout = useCallback(() => {
    session.current++;
    void request("auth/logout", "session", {}).finally(() =>
      location.replace("/login"),
    );
    setTurns([]);
    write("");
    show(null);
  }, []);
  useEffect(() => {
    const query = new URLSearchParams(location.search).get("q");
    if (query) requestAnimationFrame(() => write(query.slice(0, 980)));
    const stored = themes.indexOf(localStorage.getItem("palette") || "");
    if (stored >= 0) requestAnimationFrame(() => setTheme(stored));
  }, []);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    if (turns.length) window.scrollTo(0, document.body.scrollHeight);
  }, [turns]);
  async function send(message: string) {
    if (!message.trim() || busy) return;
    show(null);
    write("");
    const id = session.current;
    setTurns([...turns, { message }]);
    try {
      const result = await request("chat", token, { message });
      if (id === session.current) setTurns([...turns, { message, result }]);
    } catch (e) {
      if (id !== session.current) return;
      if (e instanceof Expired) {
        logout();

        return;
      }
      setTurns([...turns, { message, error: (e as Error).message }]);
    }
  }
  const login = () => router.push(token ? "/dashboard" : "/login");
  const active = turns.length > 0;
  return (
    <div className="app" data-theme={preview ?? theme}>
      <header>
        <Link href="/" className="brand">
          <svg
            viewBox="0 0 44 36"
            width="40"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4"
          >
            <path d="M2 29Q22 -15 42 29M9 31Q22 1 35 31M16 33Q22 18 28 33" />
          </svg>
          SurakshaSetu
        </Link>
        <nav>
          {[
            ["home", "Home"],
            ["plans", "Plans"],
            ["chat", "Ask Setu"],
            ["dashboard", "Dashboard"],
          ].map(([id, title]) => (
            <Link
              key={id}
              aria-current={page === id ? "page" : undefined}
              href={id === "home" ? "/" : "/" + id}
            >
              {title}
            </Link>
          ))}
        </nav>
        <div className="actions">
          <button
            className="palette-trigger"
            popoverTarget="palettes"
            aria-label={`Palette ${theme + 1}, ${themes[theme]}`}
          >
            <Palette />
            <span>Palette</span>
            {theme + 1}
            <ChevronDown />
          </button>
          <div
            id="palettes"
            popover="auto"
            onToggle={(e) => {
              if (e.currentTarget.matches(":not(:popover-open)"))
                setPreview(null);
            }}
          >
            {themes.map((name, i) => (
              <button
                key={name}
                className="option"
                data-theme={i}
                aria-pressed={theme === i}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setPreview(i);
                }}
                onPointerLeave={() => setPreview(null)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible")) setPreview(i);
                }}
                onBlur={() => setPreview(null)}
                onClick={(e) => {
                  setTheme(i);
                  setPreview(null);
                  e.currentTarget.parentElement?.hidePopover();
                  localStorage.setItem("palette", name);
                }}
              >
                <i />
                {i + 1} · {name}
                {theme === i && <Check />}
              </button>
            ))}
          </div>
          {token ? (
            <button className="primary" onClick={logout}>
              Sign out
            </button>
          ) : (
            <>
              <Link href="/login">Sign in</Link>
              <Link className="primary" href="/register">
                Register
              </Link>
            </>
          )}
        </div>
      </header>
      {page === "home" ? (
        <Landing signed={!!token} />
      ) : page === "plans" ? (
        <main className="catalog">
          <Plans
            ask={(q) => router.push("/chat?q=" + encodeURIComponent(q))}
            signed={!!token}
          />
        </main>
      ) : page === "login" || page === "register" ? (
        <Access register={page === "register"} />
      ) : page !== "chat" ? (
        <Portal page={page} profile={profile} failure={failure} />
      ) : (
        <main className={active ? "conversation" : ""}>
          {!active ? (
            <div className="intro">
              <Bridge />
              <h1>
                How can I help <em>today?</em>
              </h1>
              <p>Ask about health insurance plans, coverage, or your claims.</p>
            </div>
          ) : (
            <>
              <button
                className="new"
                disabled={busy}
                onClick={() => {
                  setTurns([]);
                  write("");
                }}
              >
                <SquarePen />
                New chat
              </button>
              <div aria-live="polite">
                {turns.map(({ message, result, error }, i) => (
                  <section key={i} className="turn">
                    <div className="bubble">{message}</div>
                    <strong>SurakshaSetu</strong>
                    {result ? (
                      <Reply
                        result={result}
                        login={login}
                        support={() => router.push("/support")}
                      />
                    ) : error ? (
                      <p role="alert">
                        {error}{" "}
                        <button className="link" onClick={() => write(message)}>
                          Edit question
                        </button>
                      </p>
                    ) : (
                      <p className="waiting">Checking…</p>
                    )}
                  </section>
                ))}
              </div>
            </>
          )}
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send((plan === "All plans" ? "" : plan + ": ") + draft.trim());
            }}
          >
            <textarea
              aria-label="Your question"
              ref={input}
              placeholder="Ask a question…"
              value={draft}
              onChange={(e) => write(e.target.value)}
              maxLength={plan === "All plans" ? 1000 : 980}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  if (draft.trim()) e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <div>
              <button
                type="button"
                className="filter"
                onClick={() => show("Plan filter")}
              >
                <Layers />
                {plan}
                <ChevronDown size={14} />
              </button>
              <button
                aria-label="Send question"
                className="send"
                disabled={busy || !draft.trim()}
              >
                <ArrowUp size={23} />
              </button>
            </div>
          </form>
          {!active && (
            <div className="suggestions">
              {questions.map(([Icon, title, q]) => (
                <button
                  key={title}
                  onClick={() =>
                    send(
                      plan === "All plans" ||
                        title === "Track a claim" ||
                        title === "Compare plans"
                        ? q
                        : title === "Check coverage"
                          ? q.replace("Setu Family", plan)
                          : plan + ": " + q,
                    )
                  }
                >
                  <Icon />
                  {title}
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          )}
        </main>
      )}
      <footer>
        <span>
          <LockKeyhole />
          Demo only · Use fictional data
        </span>
        <button onClick={() => router.push("/support")}>
          <Headphones />
          Support
        </button>
      </footer>
      <dialog
        ref={dialog}
        aria-label={panel || "Options"}
        onCancel={() => show(null)}
        onClick={(e) => {
          if (e.target === dialog.current) show(null);
        }}
      >
        <div className="panel">
          <button
            className="close"
            aria-label="Close"
            onClick={() => show(null)}
          >
            <X />
          </button>
          {panel === "Plan filter" && (
            <>
              <h2>Ask about</h2>
              {["All plans", "Setu Basic", "Setu Family", "Setu Senior"].map(
                (p) => (
                  <button
                    key={p}
                    className="option"
                    onClick={() => {
                      select(p);
                      show(null);
                      requestAnimationFrame(() => input.current?.focus());
                    }}
                  >
                    {p}
                    {p === plan && <Check />}
                  </button>
                ),
              )}
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
