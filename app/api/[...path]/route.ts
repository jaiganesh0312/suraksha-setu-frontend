import { NextRequest, NextResponse } from "next/server";

async function readBody(req: NextRequest, limit: number) {
  const length = req.headers.get("content-length");
  if (length !== null && !/^[0-9]+$/.test(length))
    return new Response(null, { status: 400 });
  if (Number(length) > limit) return new Response(null, { status: 413 });

  const reader = req.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limit) {
        void reader.cancel().catch(() => {});
        return new Response(null, { status: 413 });
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    reader.releaseLock();
  }
}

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
  const claimDownload =
    !post &&
    /^me\/cases\/CLM-[a-f0-9]{32}\/(files\/[a-f0-9]{32}|letter\/[0-9]+|wording)$/.test(
      route,
    );
  const claims =
    route === "me/cases" ||
    (post
      ? /^me\/cases\/CLM-[a-f0-9]{32}\/(action|check)$/.test(route)
      : /^me\/(cases\/CLM-[a-f0-9]{32}|claim-cover\/[a-zA-Z0-9_-]{1,128}|review\/[0-9]+)$/.test(
          route,
        ));
  if ((claims || claimDownload) && req.nextUrl.search)
    return new Response(null, { status: 422 });
  const payment =
    !post &&
    /^me\/payments\/[A-Za-z0-9_-]{1,128}$/.test(route) &&
    !allowed.includes(route);
  if (payment && req.nextUrl.search) return new Response(null, { status: 422 });
  const download =
    !post &&
    /^me\/documents\/(certificate|wording|receipt)\/[a-zA-Z0-9_-]{1,128}$/.test(
      route,
    );
  if (download && req.nextUrl.search)
    return new Response(null, { status: 422 });
  const savedChat =
    /^me\/chats\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}(\/delete)?$/.exec(
      route,
    );
  if (
    !payment &&
    !claims &&
    !claimDownload &&
    !download &&
    !allowed.includes(route) &&
    !(savedChat && Boolean(savedChat[1]) === post)
  )
    return new Response(null, { status: 404 });
  const check = claims && route.endsWith("/check");
  if (
    post &&
    ((req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/json" &&
      !(check && !req.headers.has("content-type"))) ||
      req.headers.get("sec-fetch-site") === "cross-site")
  )
    return new Response(null, { status: 403 });
  const body = post
    ? await readBody(req, claims && !check ? 13_000_000 : 1_048_576)
    : undefined;
  if (body instanceof Response) return body;
  if (check && body && !req.headers.has("content-type"))
    return new Response(null, { status: 403 });
  const stream =
    route === "chat" &&
    req.headers.get("accept")?.includes("text/event-stream");
  const query = new URLSearchParams();
  if (
    ["me/profile", "me/policy", "me/payments/history", "me/claims"].includes(
      route,
    )
  ) {
    for (const [name, value] of req.nextUrl.searchParams) {
      if (!["limit", "offset"].includes(name) || query.has(name))
        return NextResponse.json(
          { detail: "Invalid pagination." },
          { status: 422 },
        );
      query.set(name, value);
    }
  }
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
    (process.env.SURAKSHA_API_URL || "http://127.0.0.1:8000") +
      "/" +
      route +
      (query.size ? "?" + query : ""),
    {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        ...source,
        ...(stream ? { Accept: "text/event-stream" } : {}),
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([
        req.signal,
        AbortSignal.timeout(
          route === "auth/logout" ? 5000 : route === "chat" ? 180000 : 27000,
        ),
      ]),
    },
  ).catch(() => null);
  const mediaType = response?.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (stream && response?.ok && mediaType === "text/event-stream") {
    const headers = new Headers({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    for (const name of ["X-Request-ID", "Server-Timing"]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers });
  }
  if (download && response?.ok && mediaType === "application/pdf") {
    return new Response(response.body, {
      headers: {
        "Content-Security-Policy": "sandbox",
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
        "Content-Disposition":
          'attachment; filename="SurakshaSetu-' + route.split("/")[2] + '.pdf"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (claimDownload && response?.ok) {
    const media = mediaType || "";
    if (!["application/pdf", "image/png", "image/jpeg"].includes(media))
      return new Response(null, { status: 502 });
    return new Response(response.body, {
      headers: {
        "Content-Type": media,
        "Cache-Control": "private, no-store",
        "Content-Disposition":
          'attachment; filename="claim-' +
          route.split("/").at(-1) +
          "." +
          media.split("/")[1] +
          '"',
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  }
  const data =
    mediaType === "application/json"
      ? await response?.json().catch(() => null)
      : null;
  if (route === "auth/logout") {
    // Local sign-out must still work when upstream token revocation fails.
    const signedOut = NextResponse.json(
      { ok: true, revoked: response?.ok ?? false },
      { headers: { "Cache-Control": "no-store" } },
    );
    signedOut.cookies.delete("setu");
    return signedOut;
  }
  const access =
    response?.ok &&
    route === "auth/email/access" &&
    typeof data?.access_token === "string" &&
    data.access_token;
  if (
    response?.ok &&
    (!data ||
      typeof data !== "object" ||
      download ||
      (route === "auth/email/access" && !access))
  )
    return NextResponse.json(
      { detail: "Service unavailable. Please try again." },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  const result = NextResponse.json(
    access
      ? { ok: true }
      : data || { detail: "Service unavailable. Please try again." },
    {
      status:
        response && response.status >= 300 && response.status < 400
          ? 502
          : response?.status || 503,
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
  if ((response?.status === 429 || response?.status === 503) && retryAfter)
    result.headers.set("Retry-After", retryAfter);
  if (access)
    result.cookies.set("setu", access, {
      httpOnly: true,
      sameSite: "lax",
      secure:
        process.env.NODE_ENV === "production" ||
        req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 24 * 60 * 60, // The API enforces a shorter sliding idle timeout.
    });
  else if (response?.status === 401 && route.startsWith("me/"))
    result.cookies.delete("setu");
  return result;
}
export { proxy as GET, proxy as POST };
