import { NextRequest, NextResponse } from "next/server";
async function proxy(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const route = (await params).path.join("/");
  const post = req.method === "POST";
  const allowed = post
    ? [
        "auth/email/otp",
        "auth/email/access",
        "auth/logout",
        "chat",
        "me/checkout",
        "me/tickets",
        "me/checkout/verify",
      ]
    : [
        "plans",
        "me/profile",
        "me/chats",
        "me/checkout/pending",
        "me/policy",
        "me/claims",
        "me/payments/history",
        "me/payments/summary",
      ];
  const savedChat =
    /^me\/chats\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}(\/delete)?$/.exec(
      route,
    );
  if (
    !allowed.includes(route) &&
    !(savedChat && Boolean(savedChat[1]) === post)
  )
    return new Response(null, { status: 404 });
  if (
    post &&
    (req.headers.get("content-type") !== "application/json" ||
      req.headers.get("sec-fetch-site") === "cross-site")
  )
    return new Response(null, { status: 403 });
  const key = req.cookies.get("setu")?.value;
  // Only enable behind an ingress that replaces this header with the peer IP.
  // No client-supplied forwarding chain or proxy secret is passed through.
  const header = process.env.TRUSTED_CLIENT_IP_HEADER;
  const client = header && req.headers.get(header);
  const secret = process.env.OTP_PROXY_SECRET;
  const source =
    route === "auth/email/otp" && client && secret
      ? { "X-Setu-Client": client, "X-Setu-Proxy": secret }
      : undefined;
  const response = await fetch(
    (process.env.SURAKSHA_API_URL || "http://127.0.0.1:8000") + "/" + route,
    {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        ...source,
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
      body: post ? await req.text() : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(
        route === "auth/logout" ? 5000 : route === "chat" ? 60000 : 27000,
      ),
    },
  ).catch(() => null);
  const data = await response?.json().catch(() => null);
  if (route === "auth/logout") {
    // Local sign-out must still work when upstream token revocation fails.
    const signedOut = NextResponse.json(
      { ok: true, revoked: response?.ok ?? false },
      { headers: { "Cache-Control": "no-store" } },
    );
    signedOut.cookies.delete("setu");
    return signedOut;
  }
  const access = route === "auth/email/access" && data?.access_token;
  const result = NextResponse.json(
    access
      ? { ok: true }
      : data || { detail: "Service unavailable. Please try again." },
    {
      status: response?.status || 503,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
  if (route === "chat") {
    for (const header of ["X-Request-ID", "Server-Timing"]) {
      const value = response?.headers.get(header);
      if (value) result.headers.set(header, value);
    }
  }
  const retryAfter = response?.headers.get("Retry-After");
  if (route === "auth/email/otp" && response?.status === 429 && retryAfter)
    result.headers.set("Retry-After", retryAfter);
  if (access)
    result.cookies.set("setu", access, {
      httpOnly: true,
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: data.expires_in,
    });
  else if (response?.status === 401 && route.startsWith("me/"))
    result.cookies.delete("setu");
  return result;
}
export { proxy as GET, proxy as POST };
