export class Expired extends Error {}
export async function request(path: string, token = "", body?: object) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  }).catch(() => {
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

export function resumeAfterLogin(path = location.pathname + location.hash) {
  sessionStorage.setItem("returnTo", path);
}

export function returnDestination() {
  const path = sessionStorage.getItem("returnTo") || "";
  sessionStorage.removeItem("returnTo");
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

export function annualPremium(base: number, age: number) {
  return Math.round(
    base * (age <= 35 ? 1 : age <= 50 ? 1.4 : age <= 60 ? 1.9 : 2.5),
  );
}
