"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { FileDownload } from "./DocumentDownload";
import { approval } from "./portalChecks";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  FilePlus2,
  Paperclip,
  RefreshCw,
} from "lucide-react";
import type { Records } from "./memberRecords";
import { request, Expired, notifyExpiry, signInAgain, money } from "./api";
import { date } from "./recordDate";
import Loader from "./Loader";
import { SessionStatus, useSession } from "./Shell";
import "./claims.css";

type Terms = Record<string, string>;
type Entry = {
  id: string;
  status: string;
  plan_name: string;
  billed: number;
  approved: number | null;
  kind: string;
  senior_only: boolean;
  updated_at: string;
};
type Change = {
  revision: number;
  status: string;
  note: string;
  recorded_at: string;
  action: string;
};
type Claim = Entry & {
  viewer: string;
  policy_id: string;
  wording_version: string;
  remaining: number;
  admitted_on: string;
  details: Terms;
  terms: Terms;
  clauses: Terms;
  revision: number;
  actions: string[];
  flags: string[];
  events: Change[];
  files: { id: string; category: string }[];
  deductions: { reason: string; amount: number }[];
  settlement_ref: string | null;
};
const titles: Terms = {
  review: "Start review",
  request_info: "Request documents",
  respond: "Provide information",
  approve: "Approve claim",
  reject: "Reject claim",
  appeal: "Appeal decision",
  settle: "Record settlement",
  close: "Close claim",
  grievance: "Raise grievance",
  escalate: "Refer to senior officer",
};
const labels: Terms = {
  under_review: "Under review",
  needs_info: "Information requested",
  partially_approved: "Partially approved · settlement pending",
  approved: "Approved · settlement pending",
  appealed: "Appeal submitted",
};
function useClaimSelection(allowNew = false) {
  const raw = useSearchParams().get("claim") ?? "";
  const selected =
    (allowNew && raw === "new") || /^CLM-[a-f0-9]{32}$/.test(raw) ? raw : "";
  function select(id: string) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("claim", id);
    else url.searchParams.delete("claim");
    if (selected === "new") history.replaceState(null, "", url);
    else history.pushState(null, "", url);
  }
  return [selected, select] as const;
}
function status(s: string) {
  return labels[s] || s.replaceAll("_", " ");
}
function message(e: unknown) {
  if (e instanceof Expired) notifyExpiry();
  return e instanceof Error ? e.message : "Unable to complete request.";
}
function useRead<T>(path: string) {
  const [tick, refresh] = useState(0);
  const key = path + "#" + tick;
  const [state, set] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    let live = true;
    if (path)
      request("me/" + path, "session")
        .then((data) => {
          if (live) set({ key, data });
        })
        .catch((e) => {
          if (live) set({ key, error: message(e) });
        });
    return () => {
      live = false;
    };
  }, [key, path]);
  const current = state?.key === key ? state : undefined;
  const retry = () => refresh((t) => t + 1);
  return {
    data: current?.data,
    retry,
    waiting: current?.error ? (
      <p role="alert">
        {current.error}{" "}
        <button className="link" onClick={retry} type="button">
          Retry
        </button>
      </p>
    ) : (
      <Loader label="Loading…" compact />
    ),
  };
}
function TermsList({ terms }: { terms: Terms }) {
  return (
    <details className="claim-terms">
      <summary>Policy conditions and required documents</summary>
      {Object.entries(terms).map(([key, value]) => (
        <p key={key}>
          <b>{key === "deductible" ? "Schedule" : "§" + key}</b> {value}
        </p>
      ))}
      {!Object.keys(terms).length && (
        <p>
          Exact wording unavailable. Contact support before relying on coverage.
        </p>
      )}
    </details>
  );
}
function Cover({ policy }: { policy: string }) {
  const { data, waiting } = useRead<{ remaining: number; terms: Terms }>(
    "claim-cover/" + encodeURIComponent(policy),
  );
  return data ? (
    <div className="claim-cover">
      <b>{money(data.remaining)} remaining base cover</b>
      <p>
        After recorded approvals. Your payable amount depends on the enrolled
        policy terms.
      </p>
      <TermsList terms={data.terms} />
    </div>
  ) : (
    waiting
  );
}
const categories = [
  "Claim form",
  "Pre-authorisation",
  "Discharge summary",
  "Itemised bill",
  "Receipts",
  "Prescriptions",
  "Reports",
  "Bank proof",
  "Other",
];
function Upload({ required = false }: { required?: boolean }) {
  const [names, set] = useState<string[]>([]);
  return (
    <fieldset className="claim-upload">
      <legend>Supporting documents</legend>
      <p>
        PDF, JPG or PNG · 3 MB per file · 9 MB total · up to 10 files. Use
        fictional records only.
      </p>
      <input
        type="file"
        multiple
        name="documents"
        aria-label="Supporting documents"
        required={required}
        accept="application/pdf,image/png,image/jpeg"
        onChange={(e) => set(Array.from(e.target.files ?? [], (f) => f.name))}
      />
      {names.map((n, i) => (
        <label key={n + i}>
          {n}
          <select required name="category" defaultValue="">
            <option value="" disabled>
              Choose document type
            </option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      ))}
    </fieldset>
  );
}
async function pack(data: FormData) {
  const files = data
    .getAll("documents")
    .filter((f): f is File => f instanceof File && !!f.name);
  if (
    files.length > 10 ||
    files.some((f) => f.size > 3 * 1024 ** 2) ||
    files.reduce((n, f) => n + f.size, 0) > 9 * 1024 ** 2
  )
    throw new Error("Choose up to 10 files within the upload limits.");
  const categories = data.getAll("category");
  return Promise.all(
    files.map(async (file, i) => ({
      category: categories[i],
      data: await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      }),
    })),
  );
}
function Send({
  disabled = false,
  label,
  execute,
}: {
  label: string;
  disabled?: boolean;
  execute: (form: FormData) => Promise<void>;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function submit(e: FormEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form!;
    if (disabled || !form.reportValidity()) return;
    set(true);
    fail("");
    try {
      await execute(new FormData(form));
    } catch (e) {
      fail(message(e));
    } finally {
      set(false);
    }
  }
  return (
    <div>
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        disabled={busy || disabled}
        type="button"
        onClick={submit}
      >
        {busy ? "Saving…" : label}
        <ArrowRight size={16} />
      </button>
    </div>
  );
}
function FileClaim({
  policies,
  done,
}: {
  policies: Records["policies"];
  done: (id: string) => void;
}) {
  const [policy, select] = useState(policies[0]?.id || "");
  const [kind, choose] = useState("reimbursement");
  const [key] = useState(() => crypto.randomUUID());
  const p = policies.find((item) => item.id === policy);
  return (
    <form className="claim-form" onSubmit={(e) => e.preventDefault()}>
      <h3>File a claim</h3>
      <label>
        Enrolled policy
        <select
          value={policy}
          onChange={(e) => select(e.target.value)}
          required
        >
          {policies.map((item) => (
            <option key={item.id} value={item.id}>
              {item.plan_name} · {item.id.slice(-6)} · {date(item.start_date)} –{" "}
              {date(item.end_date)}
            </option>
          ))}
        </select>
      </label>
      {p && <Cover policy={policy} />}
      <div className="claim-choice">
        {["reimbursement", "cashless"].map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={kind === v}
            onClick={() => choose(v)}
          >
            {v === "cashless" ? "Cashless" : "Reimbursement"}
          </button>
        ))}
      </div>
      <p>
        {kind === "cashless"
          ? "Ask the network hospital to send pre-authorisation. Filing here does not confirm cashless treatment."
          : "Include the signed claim form, discharge summary, itemised bill, receipts and bank proof for reimbursement."}
      </p>
      <div className="claim-grid">
        <label>
          Patient name
          <input required name="patient" maxLength={100} />
        </label>
        <label>
          Relationship to policyholder
          <input
            required
            name="relationship"
            maxLength={50}
            placeholder="Self, spouse, child…"
          />
        </label>
        <label>
          Hospital
          <input name="hospital" required minLength={2} maxLength={180} />
        </label>
        <label>
          Admission type
          <select name="admission">
            <option value="emergency">Emergency</option>
            <option value="planned">Planned</option>
          </select>
        </label>
        <label>
          Admission date
          <input
            name="admitted_on"
            type="date"
            min={p?.start_date}
            max={p?.end_date}
            required
          />
        </label>
        <label>
          Discharge date{kind === "cashless" ? " (if discharged)" : ""}
          <input
            name="discharged_on"
            type="date"
            required={kind === "reimbursement"}
          />
        </label>
      </div>
      <label>
        Diagnosis and treatment
        <textarea required name="treatment" minLength={2} maxLength={1200} />
      </label>
      <label>
        {kind === "cashless" ? "Estimated cost" : "Total billed"} (₹)
        <input name="billed" required type="number" min="1" max="1000000000" />
      </label>
      <Upload required />
      <Send
        label="Submit claim"
        execute={async (data) => {
          const fields = Object.fromEntries(data);
          delete fields.documents;
          delete fields.category;
          const result = await request("me/cases", "session", {
            ...fields,
            policy_id: policy,
            request_id: key,
            kind,
            discharged_on: data.get("discharged_on") || null,
            billed: Number(data.get("billed")),
            attachments: await pack(data),
          });
          done(result.id);
        }}
      />
    </form>
  );
}
function ChangeForm({
  item,
  done,
}: {
  item: Claim;
  done: (action: string) => void;
}) {
  const [action, set] = useState("");
  const [clause, choose] = useState("");
  const [parts, edit] = useState<{ reason: string; amount: number }[]>([]);
  const { amount, valid, validParts } = approval(
    item.billed,
    item.remaining,
    parts,
  );
  const invalid = action === "approve" && !valid;
  const decision = action === "approve" || action === "reject";
  return (
    <>
      <div className="claim-actions">
        {item.actions.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={a === action}
            onClick={() => {
              set(a);
              choose("");
              edit([]);
            }}
          >
            {titles[a]}
          </button>
        ))}
      </div>
      {action && (
        <form
          key={action}
          className="claim-form"
          onSubmit={(e) => e.preventDefault()}
        >
          <h3>{titles[action]}</h3>
          {decision && (
            <label>
              Applicable clause · wording v{item.wording_version}
              <select
                name="clause"
                required
                value={clause}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Choose a clause</option>
                {Object.keys(item.clauses)
                  .filter((c) => c !== "deductible")
                  .map((c) => (
                    <option key={c} value={c}>
                      §{c} · {item.clauses[c].split(" · ")[0]}
                    </option>
                  ))}
              </select>
              {clause && (
                <span className="clause-copy">{item.clauses[clause]}</span>
              )}
            </label>
          )}
          {action === "approve" && (
            <>
              {parts.map((d, i) => (
                <div className="claim-grid" key={i}>
                  <label>
                    Deduction reason
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      value={d.reason}
                      onChange={(e) =>
                        edit(
                          parts.map((v, n) =>
                            n === i ? { ...v, reason: e.target.value } : v,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    Deduct (₹)
                    <input
                      required
                      type="number"
                      min={1}
                      max={Math.max(
                        1,
                        item.billed -
                          1 -
                          parts.reduce(
                            (sum, part, index) =>
                              index !== i &&
                              Number.isSafeInteger(part.amount) &&
                              part.amount > 0
                                ? sum + part.amount
                                : sum,
                            0,
                          ),
                      )}
                      value={d.amount || ""}
                      onChange={(e) =>
                        edit(
                          parts.map((v, n) =>
                            n === i
                              ? { ...v, amount: Number(e.target.value) }
                              : v,
                          ),
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="link"
                    onClick={() => edit(parts.filter((_, n) => n !== i))}
                  >
                    Remove deduction
                  </button>
                </div>
              ))}
              <button
                className="link"
                type="button"
                disabled={parts.length >= 10}
                onClick={() => edit([...parts, { reason: "", amount: 0 }])}
              >
                + Add deduction
              </button>
              {invalid ? (
                <p role="alert">
                  {validParts
                    ? "The approved amount must be positive and within the remaining cover. Adjust deductions or choose another action."
                    : "Enter a positive whole rupee amount for each deduction."}
                </p>
              ) : (
                <strong>
                  Approval amount {money(amount)} · {money(item.remaining)}{" "}
                  available
                </strong>
              )}
            </>
          )}
          {action === "settle" && (
            <>
              <p>
                Record only an already completed transfer of{" "}
                {money(item.approved!)} to the{" "}
                {item.details.kind === "cashless" ? "hospital" : "claimant"}.
                This does not send money.
              </p>
              <label>
                Transfer reference
                <input name="reference" required maxLength={80} />
              </label>
            </>
          )}
          {!["review", "close", "settle"].includes(action) && (
            <label>
              Explanation shared with the member
              <textarea required name="note" maxLength={900} />
            </label>
          )}
          {["respond", "appeal"].includes(action) && <Upload />}
          <Send
            disabled={invalid}
            label={
              action === "approve" && parts.length
                ? "Confirm partial approval"
                : "Confirm · " + titles[action]
            }
            execute={async (data) => {
              await request("me/cases/" + item.id + "/action", "session", {
                revision: item.revision,
                action,
                deductions: parts,
                clause: data.get("clause") || "",
                note: data.get("note") || "",
                reference: data.get("reference") || "",
                attachments: await pack(data),
              });
              done(action);
            }}
          />
        </form>
      )}
    </>
  );
}
function Check({ id }: { id: string }) {
  const [result, set] = useState<{
      ai: boolean;
      missing: string[];
      evidence: { category: string; matches: string[] }[];
    }>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <div className="claim-cover">
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={async () => {
          wait(true);
          fail("");
          try {
            set(await request("me/cases/" + id + "/check", "session", {}));
          } catch (e) {
            fail(message(e));
          } finally {
            wait(false);
          }
        }}
      >
        {busy ? "Checking…" : "Check supporting documents"}
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <p>
            {result.ai ? "AI-assisted policy checklist" : "Standard checklist"}{" "}
            · confirm requirements manually.
          </p>
          <p>
            Check applicability of missing items ·{" "}
            {result.missing.join(", ") || "None identified"}
          </p>
          <p>
            Local text matches in the first three pages of up to five PDFs.
            Images and bank proof require manual checks.
          </p>
          {result.evidence.map((e, i) => (
            <p key={i}>
              {e.category} · {e.matches.join(", ") || "No text matches"}
            </p>
          ))}
        </>
      )}
    </div>
  );
}
function Case({
  id,
  back,
  changed,
}: {
  id: string;
  back: () => void;
  changed: () => void;
}) {
  const { data: c, waiting, retry } = useRead<Claim>("cases/" + id);
  return (
    <article className="claim-case">
      <div className="claim-bar">
        <button type="button" className="link" onClick={back}>
          <ArrowLeft size={15} /> Back to claims
        </button>
        <button type="button" className="link" onClick={retry}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {!c ? (
        waiting
      ) : (
        <>
          <small>{id}</small>
          <div className="claim-bar">
            <h3>{c.plan_name}</h3>
            <b className="claim-status">{status(c.status)}</b>
          </div>
          <div className="claim-totals">
            <div>
              Claimed<b>{money(c.billed)}</b>
            </div>
            <div>
              Approved<b>{c.approved === null ? "—" : money(c.approved)}</b>
            </div>
            <div>
              Remaining base cover<b>{money(c.remaining)}</b>
            </div>
          </div>
          <dl>
            {Object.entries({
              Policy: c.policy_id,
              Admission: date(c.admitted_on),
              ...c.details,
            }).map(
              ([key, value]) =>
                value && (
                  <div key={key}>
                    <dt>{key.replaceAll("_", " ")}</dt>
                    <dd>{key === "discharged_on" ? date(value) : value}</dd>
                  </div>
                ),
            )}
            {c.deductions.map((d, i) => (
              <div key={i}>
                <dt>{d.reason}</dt>
                <dd>−{money(d.amount)}</dd>
              </div>
            ))}
            {c.settlement_ref && (
              <div>
                <dt>Transfer reference</dt>
                <dd>{c.settlement_ref}</dd>
              </div>
            )}
          </dl>
          {c.viewer !== "finance" && (
            <>
              <TermsList terms={c.terms} />
              {Object.keys(c.terms).length > 0 && (
                <FileDownload
                  path={"me/cases/" + id + "/wording"}
                  name={id + "-wording"}
                  wording
                >
                  Full wording · v{c.wording_version} (PDF)
                </FileDownload>
              )}
            </>
          )}
          <h4>Documents</h4>
          <div className="claim-actions">
            {c.files.map((f) => (
              <FileDownload
                key={f.id}
                path={"me/cases/" + id + "/files/" + f.id}
                name={id + "-" + f.id}
                images
              >
                <Paperclip size={14} />
                {f.category}
              </FileDownload>
            ))}
          </div>
          {c.flags.map((f) => (
            <p key={f}>
              <b>Review flag</b> · {f}
            </p>
          ))}
          {["officer", "senior"].includes(c.viewer) && <Check id={id} />}
          <ChangeForm
            item={c}
            done={(action) => {
              if (
                c.viewer === "member" ||
                action === "review" ||
                action === "request_info"
              )
                retry();
              else back();
              changed();
            }}
          />
          {c.status === "rejected" && c.details.kind === "cashless" && (
            <p>
              Denial of a cashless request does not by itself deny
              reimbursement. Review the decision and the reimbursement procedure
              in your wording.
            </p>
          )}
          <h4>Claim activity</h4>
          {c.events.map((e) => (
            <div className="claim-event" key={e.revision}>
              <b>
                {e.action === "grievance"
                  ? "Grievance filed"
                  : status(e.status)}
              </b>{" "}
              · {new Date(e.recorded_at).toLocaleString("en-IN")}
              {e.note && <p>{e.note}</p>}
              {["approve", "reject", "settle"].includes(e.action) && (
                <FileDownload
                  path={"me/cases/" + id + "/letter/" + e.revision}
                  name={id + "-letter-" + e.revision}
                >
                  Download{" "}
                  {e.action === "settle"
                    ? "settlement receipt"
                    : "decision letter"}{" "}
                  (PDF)
                </FileDownload>
              )}
            </div>
          ))}
        </>
      )}
    </article>
  );
}
export function ClaimDesk({
  policies,
  claims,
  refresh,
}: {
  policies: Records["policies"];
  claims: Records["claims"];
  refresh: () => void;
}) {
  const [selected, select] = useClaimSelection(true);
  const { data, waiting, retry } = useRead<{
    role: string | null;
    updates: (Change & { id: string; plan_name: string })[];
  }>("cases");
  const eligible = policies.filter((p) =>
    ["active", "expired"].includes(p.status),
  );
  function reload() {
    refresh();
    retry();
  }
  if (selected === "new")
    return (
      <article>
        <button className="link" onClick={() => select("")}>
          <ArrowLeft size={16} /> Back to claims
        </button>
        <FileClaim
          policies={eligible}
          done={(id) => {
            select(id);
            reload();
          }}
        />
      </article>
    );
  if (selected)
    return (
      <Case
        key={selected}
        id={selected}
        back={() => {
          select("");
          reload();
        }}
        changed={reload}
      />
    );
  return (
    <article className="claim-desk">
      <div className="claim-bar">
        <button
          className="primary"
          disabled={!eligible.length}
          onClick={() => select("new")}
        >
          <FilePlus2 size={17} /> File a claim
        </button>
        {data?.role && <Link href="/review">Staff dashboard →</Link>}
        <button className="link" onClick={reload}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      {!eligible.length && <p>Choose an enrolled policy to file a claim.</p>}
      {!data
        ? waiting
        : data.updates.length > 0 && (
            <>
              <h4>Latest updates</h4>
              {data.updates.map((u) => (
                <button
                  className="claim-row"
                  key={u.id + "-" + u.revision}
                  onClick={() => select(u.id)}
                >
                  <span>
                    {u.plan_name}
                    <small>
                      {status(u.status)} · {date(u.recorded_at)}
                    </small>
                    {u.note}
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))}
            </>
          )}
      <h4>Claim history</h4>
      {!claims.length && (
        <p>
          No claims on file. Once submitted, your claim and review updates will
          appear here.
        </p>
      )}
      {claims.map((c) => {
        const policy = policies.find((p) => p.id === c.policy_id);
        const summary = (
          <>
            <span>
              <b>{policy?.plan_name || c.policy_id}</b>
              <small>
                {c.id} · {date(c.admitted_on)}
              </small>
            </span>
            <span>
              {money(c.billed)} billed
              <small>
                {c.approved == null
                  ? "No approval recorded"
                  : money(c.approved) + " approved"}
              </small>
            </span>
            <span className="claim-status">{status(c.status)}</span>
          </>
        );
        return c.id.startsWith("CLM-") ? (
          <button className="claim-row" key={c.id} onClick={() => select(c.id)}>
            {summary}
            <ArrowRight size={16} />
          </button>
        ) : (
          <div key={c.id}>
            <div className="claim-row">{summary}</div>
            {c.note && <p>{c.note}</p>}
            <Link href={"/policies#" + c.policy_id}>View policy</Link>
          </div>
        );
      })}
    </article>
  );
}
export function ReviewDesk() {
  const { profile } = useSession();
  const [offset, page] = useState(0),
    [selected, select] = useClaimSelection();
  const { data, waiting, retry } = useRead<{
    role: string;
    stats: { status: string; total: number; billed: number }[];
    items: Entry[];
    more: boolean;
  }>(profile ? "review/" + offset : "");
  useEffect(() => {
    if (profile === null) signInAgain();
  }, [profile]);
  if (!profile) return <SessionStatus />;
  return (
    <main className="workspace review-desk">
      <section>
        <Link href="/claims">← My claims</Link>
        <div className="heading">
          <h2>Claims review</h2>
          <button className="link" onClick={retry}>
            Refresh queue
          </button>
        </div>
        {selected ? (
          <Case
            key={selected}
            id={selected}
            back={() => select("")}
            changed={retry}
          />
        ) : !data ? (
          waiting
        ) : (
          <article>
            <small>{data.role} · Work queue</small>
            <div className="claim-totals">
              {data.stats.map((s) => (
                <div key={s.status}>
                  {status(s.status)}
                  <b>
                    {s.total} · {money(Number(s.billed))}
                  </b>
                </div>
              ))}
            </div>
            {!data.items.length && <p>No claims on this page.</p>}
            {data.items.map((c) => (
              <button
                key={c.id}
                className="claim-row"
                onClick={() => select(c.id)}
              >
                <span>
                  <b>{c.plan_name}</b>
                  <small>
                    {c.kind} · {date(c.updated_at)} · {c.id.slice(-8)}
                  </small>
                </span>
                <span>{money(c.approved ?? c.billed)}</span>
                <span className="claim-status">{status(c.status)}</span>
                <ArrowRight size={16} />
              </button>
            ))}
            <div className="pagination">
              <button disabled={!offset} onClick={() => page(offset - 20)}>
                Previous
              </button>
              <button disabled={!data.more} onClick={() => page(offset + 20)}>
                Next
              </button>
            </div>
          </article>
        )}
      </section>
    </main>
  );
}
