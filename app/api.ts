export class Expired extends Error {}
export class MissingRecord extends Error {}
export function notifyExpiry() {
  window.dispatchEvent(new Event("session-expired"));
}
export class RateLimited extends Error {
  seconds: number;
  constructor(message: string, retry: string | null) {
    super(message);
    const delay =
      retry && /^\d+$/.test(retry)
        ? Number(retry)
        : Math.ceil((Date.parse(retry ?? "") - Date.now()) / 1000);
    this.seconds = Number.isFinite(delay) ? Math.max(1, delay) : 60;
  }
}
export function stored(key: string) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (value && typeof value === "object" && !Array.isArray(value))
      return value;
  } catch {
    return null;
  }
  return null;
}
function interrupted(signal?: AbortSignal) {
  return new Error(
    signal?.reason?.name === "TimeoutError"
      ? "The request took too long. Please try again."
      : signal?.aborted
        ? "Generation stopped."
        : "The reply was interrupted. Please retry.",
  );
}
export async function readChatEvents(
  stream: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
  signal?: AbortSignal,
) {
  const reader = stream.getReader();
  const stop = () => {
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", stop, { once: true });
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  try {
    while (true) {
      if (signal?.aborted) throw interrupted(signal);
      const { value, done } = await reader.read().catch(() => {
        throw interrupted(signal);
      });
      if (signal?.aborted) throw interrupted(signal);
      if (done) throw new Error("The reply was interrupted. Please retry.");
      buffer = (buffer + decoder.decode(value, { stream: true })).replaceAll(
        "\r\n",
        "\n",
      );
      let end;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const fields = buffer.slice(0, end).split("\n");
        buffer = buffer.slice(end + 2);
        const event = fields
          .find((line) => line.startsWith("event:"))
          ?.slice(6)
          .trim();
        const payload = fields
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5))
          .join("\n");
        if (!payload) continue;
        let data;
        try {
          data = JSON.parse(payload);
        } catch {
          throw interrupted(signal);
        }
        if (event === "done") {
          if (
            typeof data?.answer !== "string" ||
            !Array.isArray(data.citations)
          )
            throw interrupted(signal);
          return data;
        }
        if (event === "error") {
          if (data?.status === 401) throw new Expired("Sign in again.");
          throw new Error(
            typeof data?.detail === "string"
              ? data.detail
              : "Unable to complete the reply.",
          );
        }
        if (event === "delta" && typeof data === "string") {
          text += data;
          onText(text);
        }
      }
    }
  } finally {
    signal?.removeEventListener("abort", stop);
    await reader.cancel().catch(() => {});
  }
}

export async function request(
  path: string,
  token = "",
  body?: object,
  onText?: (text: string) => void,
  controller?: AbortSignal,
) {
  const timeout = AbortSignal.timeout(path === "chat" ? 185000 : 32000);
  const signal = controller ? AbortSignal.any([controller, timeout]) : timeout;
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(onText ? { Accept: "text/event-stream" } : {}),
    },
    body: JSON.stringify(body),
  }).catch((e) => {
    if (signal.aborted) throw interrupted(signal);
    if (e.name === "TimeoutError")
      throw new Error("The request took too long. Please try again.");
    throw new Error("Connection failed. Check your network and try again.");
  });
  if (
    onText &&
    response.ok &&
    response.body &&
    response.headers.get("content-type")?.startsWith("text/event-stream")
  ) {
    return readChatEvents(response.body, onText, signal);
  }
  const data = await response.json().catch(() => null);
  if (signal.aborted) throw interrupted(signal);
  if (response.status === 429)
    throw new RateLimited(
      typeof data?.detail === "string"
        ? data.detail
        : "Please wait and try again.",
      response.headers.get("Retry-After"),
    );
  if (response.status === 401 && token) throw new Expired("Sign in again.");
  if (response.status === 404)
    throw new MissingRecord(
      typeof data?.detail === "string" ? data.detail : "Record unavailable.",
    );
  if (!response.ok || !data)
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "The insurance service is unavailable. Please try again.",
    );
  return data;
}
export const money = (amount: number) => "₹" + amount.toLocaleString("en-IN");

export function resumeAfterLogin(
  path = location.pathname +
    (["/plans", "/claims", "/review"].includes(location.pathname)
      ? location.search
      : "") +
    location.hash,
) {
  sessionStorage.setItem("returnTo", path);
}

export function returnDestination() {
  const path = sessionStorage.getItem("returnTo") || "";
  sessionStorage.removeItem("returnTo");
  if (/^\/(claims|review)\?claim=CLM-[a-f0-9]{32}$/.test(path)) return path;
  if (/^\/payments\/[\w-]+$/.test(path)) return path;
  if (/^\/plans\?review=[\w-]+$/.test(path)) return path;
  return /^\/(plans|policies|claims|dashboard|review|installments|payments|support|profile|chat)(#[\w-]+)?$/.test(
    path,
  )
    ? path
    : "/dashboard";
}

export function signInAgain() {
  resumeAfterLogin();
  location.replace("/login");
}
