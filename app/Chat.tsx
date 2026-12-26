"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  Columns2,
  CreditCard,
  FileHeart,
  Layers,
  ShieldCheck,
  SquarePen,
  X,
} from "lucide-react";
import Loader from "./Loader";
import Bridge from "./Bridge";

import { useSession, SessionStatus } from "./Shell";
import { useRouter } from "next/navigation";
import { Expired, request, resumeAfterLogin } from "./api";

const planNames = ["Setu Basic", "Setu Family", "Setu Senior"];
const questions = [
  [
    Columns2,
    "Compare plans",
    [
      "room rent limits",
      "co-payment percentages",
      "waiting periods for pre-existing conditions",
      "maternity benefits",
    ].map((topic) => "Compare " + planNames.join(", ") + " " + topic + "."),
  ],
  [
    ShieldCheck,
    "Check coverage",
    [
      "Is maternity covered?",
      "What are the exclusions?",
      "What is the waiting period for pre-existing conditions?",
      "What is the room rent limit?",
    ],
  ],
  [
    CreditCard,
    "Premium payments",
    [
      "Can I pay my premium in installments?",
      "When is my next installment due?",
      "Show my payment history.",
    ],
  ],
  [
    FileHeart,
    "Track a claim",
    ["What is the status of my claim?", "How do I file a claim?"],
  ],
] as const;

function questionContext(draft: string, plan: string, previous?: Turn) {
  const question = draft.trim();
  const explicit = planNames.filter((name) =>
    question.toLowerCase().includes(name.toLowerCase()),
  );
  const prior = previous?.result?.status === "answered" ? previous.message : "";
  const topic = prior.match(
    /\b(maternity|room rent|ambulance|dental|pre-existing (?:conditions|diseases)|co-payment|premium installments?)\b/i,
  )?.[0];
  const followUp =
    /^(how long|how much|what about|and |is (it|that)|what('s| is) (the |its )?(wait|limit)|does (it|that))/i.test(
      question,
    );
  const benefit =
    followUp &&
    topic &&
    !/maternity|room rent|ambulance|dental|pre-existing|co-payment|premium|claim|ticket|payment/i.test(
      question,
    )
      ? topic.toLowerCase()
      : undefined;
  const priorPlans = planNames.filter((p) =>
    prior.toLowerCase().includes(p.toLowerCase()),
  );
  const subject =
    plan === "All plans" && followUp && priorPlans.length === 1
      ? priorPlans[0]
      : plan;
  const scope =
    !explicit.length &&
    subject !== "All plans" &&
    !/my claim|my payment|my next|ticket/i.test(question)
      ? subject
      : undefined;
  return { plan_context: scope, benefit_context: benefit };
}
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
type Panel = "Plan filter" | (typeof questions)[number][1];
function Reply({
  result: r,
  login,
  support,
}: {
  result: Answer;
  login?: () => void;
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
      {login && r.branches?.some((b) => b.status === "login") && (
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

export default function Chat() {
  const router = useRouter();
  const { profile } = useSession();
  const token = profile ? "session" : "";
  const [panel, show] = useState<Panel | null>(null);
  const [draft, write] = useState(""),
    [plan, select] = useState("All plans");
  const [turns, setTurns] = useState<Turn[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const session = useRef(0);
  const busy =
    turns.length > 0 && !turns.at(-1)?.result && !turns.at(-1)?.error;
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const scope = params.get("plan");
    const frame = requestAnimationFrame(() => {
      const saved = sessionStorage.getItem("chatDraft");
      if (scope && planNames.includes(scope)) {
        select(scope);
        input.current?.focus();
      } else if (saved) {
        const resume = saved.startsWith("{") ? JSON.parse(saved) : {};
        if (Date.now() - resume.time < 600000) {
          write(resume.message);
          setTurns(resume.turns);
          select(resume.plan);
        }
        sessionStorage.removeItem("chatDraft");
      } else if (params.get("q")) write(params.get("q")!.slice(0, 980));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    if (turns.length) window.scrollTo(0, document.body.scrollHeight);
  }, [turns]);
  // Only guest conversations are carried across an explicit sign-in.
  function saveGuestChat(message: string) {
    sessionStorage.setItem(
      "chatDraft",
      JSON.stringify({
        message,
        plan,
        turns: token ? [] : turns,
        time: Date.now(),
      }),
    );
    resumeAfterLogin("/chat");
  }
  async function send(message: string) {
    if (!message.trim() || busy) return;
    show(null);
    write("");
    const context = questionContext(message, plan, turns.at(-1));
    const id = session.current;
    setTurns([...turns, { message }]);
    try {
      const result = await request("chat", token, { message, ...context });
      if (id === session.current) setTurns([...turns, { message, result }]);
    } catch (e) {
      if (id !== session.current) return;
      if (e instanceof Expired) {
        saveGuestChat(message);
        location.replace("/login");

        return;
      }
      setTurns([...turns, { message, error: (e as Error).message }]);
    }
  }
  function login(message: string) {
    saveGuestChat(message);
    router.push("/login");
  }
  if (profile === undefined) return <SessionStatus />;
  const active = turns.length > 0;
  return (
    <>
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
              onClick={() => {
                session.current++;
                setTurns([]);
                select("All plans");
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
                      login={token ? undefined : () => login(message)}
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
                    <Loader compact label="Checking…" />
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
            send(draft.trim());
          }}
        >
          <textarea
            aria-label="Your question"
            ref={input}
            placeholder="Ask a question…"
            value={draft}
            onChange={(e) => write(e.target.value)}
            maxLength={940}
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
            {questions.map(([Icon, title]) => (
              <button key={title} onClick={() => show(title)}>
                <Icon />
                {title}
              </button>
            ))}
          </div>
        )}
      </main>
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
          {panel && panel !== "Plan filter" && (
            <>
              <h2>{panel}</h2>
              {questions
                .find(([, title]) => title === panel)?.[2]
                .map((question) => (
                  <button
                    className="option"
                    key={question}
                    onClick={() => {
                      write(question);
                      show(null);

                      requestAnimationFrame(() => input.current?.focus());
                    }}
                  >
                    {question}
                  </button>
                ))}
            </>
          )}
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
    </>
  );
}
