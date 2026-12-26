export class Expired extends Error {}
export async function request(path: string, token = "", body?: object) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(path === "chat" ? 65000 : 32000),
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  }).catch((e) => {
    if (e.name === "TimeoutError")
      throw new Error("The request took too long. Please try again.");
    throw new Error("Connection failed. Check your network and try again.");
  });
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
  if (/^\/plans\?review=[\w-]+$/.test(path)) return path;
  return /^\/(plans|policies|claims|dashboard|installments|payments|support|profile|chat)(#[\w-]+)?$/.test(
    path,
  )
    ? path
    : "/dashboard";
}

export function signInAgain() {
  resumeAfterLogin();
  location.replace("/login");
}
