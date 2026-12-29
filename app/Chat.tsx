"use client";
import Brand from "./Brand";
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
import SavedChats from "./SavedChats";
import Loader from "./Loader";
import Bridge from "./Bridge";

import { useSession, SessionStatus } from "./Shell";
import { useRouter } from "next/navigation";
import {
  Expired,
  notifyExpiry,
  stored,
  request,
  resumeAfterLogin,
} from "./api";
import { useCatalog } from "./catalog";

import { answerBlocks } from "./answerBlocks";

function AnswerText({ text }: { text: string }) {
  return answerBlocks(text).map((part, index) =>
    typeof part === "string" ? (
      <p key={index} style={{ whiteSpace: "pre-wrap" }}>
        {part}
      </p>
    ) : (
      <div
        className="policy-comparison"
        key={index}
        tabIndex={0}
        role="region"
        aria-label="Plan comparison"
      >
        <table>
          <thead>
            <tr>
              {part.headers.map((header, i) => (
                <th scope="col" key={i}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {part.rows.map(([plan, ...terms], i) => (
              <tr key={i}>
                <th scope="row">{plan}</th>
                {terms.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  );
}

function buildQuestions(sample: string[]) {
  return [
    [
      Columns2,
      "Compare plans",
      [
        "room rent limits",
        "co-payment percentages",
        "waiting periods for pre-existing conditions",
        "maternity benefits",
      ].map((topic) => "Compare " + sample.join(" and ") + " " + topic + "."),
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
}

const topics = [
  "sum insured",
  "room rent",
  "hospitalisation",
  "ambulance",
  "day care",
  "maternity",
  "waiting period",
  "co-payment",
  "exclusions",
  "cancellation",
  "premium installments",
];

function questionContext(
  draft: string,
  plan: string,
  turns: Turn[],
  planNames: string[],
) {
  const question = draft.trim();
  const last = turns.at(-1)?.result;
  if (
    last?.path === "quote_age" &&
    /^(?:(?:i am|i['’]?m|my age is|age) )?\d{1,3}(?: years?(?: old)?| yrs?)?[!.]?$/i.test(
      question,
    )
  ) {
    return { benefit_context: "lowest premium" };
  }
  // Never let a public filter change a private request into a plan lookup.
  if (
    /\b(my|our|ticket|payments?|installments?|claim status|how much do i owe)\b/i.test(
      question,
    )
  )
    return {};
  const explicit = planNames.some((name) =>
    question.toLowerCase().includes(name.toLowerCase()),
  );
  const followUp =
    /^(how long|how much|what about|and |is (it|that)|what('s| is) (the |its )?(wait|limit)|does (it|that))/i.test(
      question,
    );
  const citations =
    last?.status === "answered" && !last.branches?.length
      ? (last.citations ?? [])
      : [];
  const previousPlans = [...new Set(citations.map((c) => c.plan_name))];
  const shortPlan = followUp
    ? planNames.find((name) =>
        new RegExp(
          "\\b" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b",
          "i",
        ).test(question),
      )
    : undefined;
  const context =
    shortPlan ??
    (plan !== "All plans"
      ? plan
      : followUp && previousPlans.length === 1
        ? previousPlans[0]
        : undefined);
  const hasTopic =
    /maternity|room|ambulance|dental|pre-existing|co-pay|premium|claim|sum insured|cataract|day care|exclusions|waiting period|cancel|hospitalisation/i.test(
      question,
    );
  const heading = citations[0]?.heading.toLowerCase();
  const benefit =
    followUp &&
    !hasTopic &&
    previousPlans.length === 1 &&
    previousPlans[0] === context
      ? topics.find((topic) => heading?.includes(topic))
      : undefined;
  return {
    plan_context: explicit ? undefined : context,
    benefit_context: benefit,
  };
}
type Answer = {
  path?: string;
  history_error?: boolean;
  conversation_id?: string;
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
export type Turn = {
  message: string;
  private?: boolean;
  result?: Answer;
  partial?: string;
  error?: string;
};
type Panel = "Plan filter" | ReturnType<typeof buildQuestions>[number][1];
function Reply({
  result: r,
  onLogin,
  support,
}: {
  result: Answer;
  onLogin?: () => void;
  support: () => void;
}) {
  return (
    <>
      <AnswerText text={r.answer} />
      {r.history_error && (
        <p role="alert">
          This reply could not be saved. Your answer is still available here.
        </p>
      )}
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
      {onLogin && r.branches?.some((b) => b.status === "login") && (
        <button className="link" onClick={onLogin}>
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

// Persist only the guest draft supplied by a sign-in event.
function saveGuestChat(message: string, plan: string, turns: Turn[]) {
  sessionStorage.setItem(
    "chatDraft",
    JSON.stringify({ message, plan, turns, time: Date.now() }),
  );
  resumeAfterLogin("/chat");
}

export default function Chat() {
  const router = useRouter();
  const { profile } = useSession();
  const { plans: catalogPlans, status } = useCatalog();
  const planNames = catalogPlans.map((p) => p.name);
  const token = profile ? "session" : "";
  const [panel, show] = useState<Panel | null>(null);
  const [draft, write] = useState(""),
    [requestedPlan, select] = useState("All plans");
  const plan = planNames.includes(requestedPlan) ? requestedPlan : "All plans";
  const waitingForPlan = requestedPlan !== "All plans" && !planNames.length;
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const left = planNames.includes(first) ? first : planNames[0];
  const others = planNames.filter((name) => name !== left);
  const right = others.includes(second) ? second : others[0];
  const questions = buildQuestions([left, right]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const [save, setSave] = useState(false);
  const [thread, setThread] = useState<string>();
  const inFlight = useRef<AbortController | null>(null);
  const follow = useRef(true);
  useEffect(() => {
    const track = () => {
      follow.current =
        document.documentElement.scrollHeight -
          window.innerHeight -
          window.scrollY <
        120;
    };
    window.addEventListener("scroll", track, { passive: true });
    return () => {
      window.removeEventListener("scroll", track);
      if (inFlight.current) {
        inFlight.current.abort();
        inFlight.current = null;
        setTurns((items) =>
          items.map((t, i) =>
            i === items.length - 1 && !t.result && !t.error && !t.private
              ? { message: t.message, error: "Generation stopped." }
              : t,
          ),
        );
      }
    };
  }, []);
  function changeChat(id?: string, history: Turn[] = []) {
    inFlight.current?.abort();
    inFlight.current = null;
    follow.current = true;
    setThread(id);
    setSave(Boolean(id));
    setTurns(history);
    select("All plans");
    write("");
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  const busy =
    turns.length > 0 &&
    !turns.at(-1)?.private &&
    !turns.at(-1)?.result &&
    !turns.at(-1)?.error;
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const scope = params.get("plan");
    const frame = requestAnimationFrame(() => {
      const saved = stored("chatDraft");
      if (scope) {
        select(scope);
        input.current?.focus();
      } else if (saved) {
        const resume = saved;
        if (
          typeof resume.message === "string" &&
          typeof resume.plan === "string" &&
          Array.isArray(resume.turns) &&
          resume.turns.every(
            (t: Turn) =>
              typeof t?.message === "string" &&
              (typeof t.error === "string" ||
                (typeof t.result?.answer === "string" &&
                  Array.isArray(t.result.citations) &&
                  Array.isArray(t.result.branches))),
          ) &&
          Date.now() - resume.time < 600000
        ) {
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
    if (!turns.length || !follow.current) return;
    const frame = requestAnimationFrame(() => {
      if (follow.current)
        window.scrollTo(0, document.documentElement.scrollHeight);
    });
    return () => cancelAnimationFrame(frame);
  }, [turns]);
  async function send(message: string) {
    if (!message.trim() || busy || waitingForPlan) return;
    show(null);
    write("");
    const context = questionContext(message, plan, turns, planNames);
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    follow.current = true;
    setTurns([...turns, { message }]);
    try {
      const result = await request(
        "chat",
        token,
        {
          message,
          ...context,
          ...(token && save
            ? { save_history: true, conversation_id: thread }
            : {}),
        },
        (partial) => {
          if (controller === inFlight.current)
            setTurns([...turns, { message, partial }]);
        },
        controller.signal,
      );
      if (controller === inFlight.current) {
        if (result.conversation_id) setThread(result.conversation_id);
        setTurns([...turns, { message, result }]);
      }
    } catch (e) {
      if (controller !== inFlight.current) return;
      if (e instanceof Expired && token) {
        notifyExpiry();
        setTurns(turns);
        write(message);
        return;
      }
      if (e instanceof Expired) {
        saveGuestChat(message, plan, token ? [] : turns);
        location.replace("/login");

        return;
      }
      setTurns([...turns, { message, error: (e as Error).message }]);
    } finally {
      if (inFlight.current === controller) inFlight.current = null;
    }
  }
  function login(message: string) {
    saveGuestChat(message, plan, token ? [] : turns);
    router.push("/login");
  }
  if (profile === undefined) return <SessionStatus />;
  const active = turns.length > 0;
  return (
    <>
      <main className={active ? "conversation" : ""}>
        {(token || active) && (
          <div className="chat-tools">
            {token && (
              <SavedChats
                busy={busy}
                resume={changeChat}
                removed={(id) => {
                  if (id === thread) changeChat();
                }}
              />
            )}
            {active && (
              <button className="new" onClick={() => changeChat()}>
                <SquarePen /> New chat
              </button>
            )}
          </div>
        )}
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
            <div role="status" className="chat-announcement">
              {busy
                ? "Generating reply"
                : turns.at(-1)?.result
                  ? "Reply ready"
                  : ""}
            </div>
            <div>
              {turns.map(
                ({ message, result, error, partial, private: omitted }, i) =>
                  omitted ? (
                    <p key={i} className="chat-omitted">
                      A private request was omitted. Ask again for current
                      account details.
                    </p>
                  ) : (
                    <section key={i} className="turn">
                      <div className="bubble">{message}</div>
                      <strong>
                        <Brand />
                      </strong>
                      {result ? (
                        <Reply
                          result={result}
                          onLogin={token ? undefined : () => login(message)}
                          support={() => router.push("/support")}
                        />
                      ) : error ? (
                        <p role="alert">
                          {error}{" "}
                          <button
                            className="link"
                            onClick={() => write(message)}
                          >
                            Edit question
                          </button>
                        </p>
                      ) : partial ? (
                        <div aria-busy="true">
                          <AnswerText text={partial} />
                        </div>
                      ) : (
                        <Loader compact label="Checking…" />
                      )}
                    </section>
                  ),
              )}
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
          {busy && (
            <button
              type="button"
              className="link"
              onClick={() => inFlight.current?.abort()}
            >
              Stop generating
            </button>
          )}
          {token && (
            <label className="chat-save">
              <input
                type="checkbox"
                checked={save}
                disabled={busy}
                onChange={(e) => {
                  setSave(e.target.checked);
                  if (!e.target.checked) setThread(undefined);
                }}
              />
              Save to history
              {save && <span>New messages · 30 days</span>}
            </label>
          )}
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
              disabled={busy || !draft.trim() || waitingForPlan}
            >
              <ArrowUp size={23} />
            </button>
          </div>
        </form>
        {!active && (
          <div className="suggestions">
            {questions.map(([Icon, title]) => (
              <button
                key={title}
                disabled={title === "Compare plans" && !right}
                onClick={() => {
                  if (title === "Compare plans") setFirst(plan);
                  show(title);
                }}
              >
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
              {panel === "Compare plans" && (
                <div className="quote-inputs">
                  <label>
                    First plan
                    <select
                      value={left}
                      onChange={(e) => setFirst(e.target.value)}
                    >
                      {planNames.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Second plan
                    <select
                      value={right}
                      onChange={(e) => setSecond(e.target.value)}
                    >
                      {others.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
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
              {status}
              {["All plans", ...planNames].map((p) => (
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
              ))}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
