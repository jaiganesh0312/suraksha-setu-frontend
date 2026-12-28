export class Expired extends Error {}
export async function readChatEvents(
  stream: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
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
        const data = JSON.parse(payload);
        if (event === "done") return data;
        if (event === "error") {
          if (data.status === 401) throw new Expired("Sign in again.");
          throw new Error(data.detail || "Unable to complete the reply.");
        }
        if (event === "delta" && typeof data === "string") {
          text += data;
          onText(text);
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function request(
  path: string,
  token = "",
  body?: object,
  onText?: (text: string) => void,
) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(path === "chat" ? 185000 : 32000),
    headers: {
      "Content-Type": "application/json",
      ...(onText ? { Accept: "text/event-stream" } : {}),
    },
    body: JSON.stringify(body),
  }).catch((e) => {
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
    return readChatEvents(response.body, onText);
  }
  const data = await response.json().catch(() => null);
  if (response.status === 401 && token) throw new Expired("Sign in again.");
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
    (location.pathname === "/plans" ? location.search : "") +
    location.hash,
) {
  sessionStorage.setItem("returnTo", path);
}

export function returnDestination() {
  const path = sessionStorage.getItem("returnTo") || "";
  sessionStorage.removeItem("returnTo");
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
