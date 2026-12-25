export class Expired extends Error {}
export async function request(path: string, token = "", body?: object) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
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
