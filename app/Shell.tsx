"use client";
import { createContext, useContext, useEffect, useState, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  UserRound,
  LogOut,
  Headphones,
  LayoutDashboard,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { sessionTransition } from "./portalChecks";
import Brand from "./Brand";
import Loader from "./Loader";
import type { Member } from "./Portal";
import { request, Expired } from "./api";

// Retain checkout proofs only in memory for the lifetime of this signed-in shell.
// A cached route can be evicted while a gateway callback is in flight.
type CheckoutProof = {
  receipt: string;
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};
type Proofs = Record<string, CheckoutProof | undefined>;
export const CheckoutContext = createContext<{
  proofs: Proofs;
  update: (key: string, value?: CheckoutProof) => void;
}>({ proofs: {}, update: () => {} });
const Session = createContext<{
  profile?: Member | null;
  failure: string;
  retry: () => void;
}>({ retry: () => {}, failure: "" });
export const useSession = () => useContext(Session);
export function SessionStatus() {
  const { failure, retry } = useSession();
  return (
    <main>
      {failure ? (
        <p role="alert">
          We couldn’t check your session. <button onClick={retry}>Retry</button>
        </p>
      ) : (
        <Loader label="Checking your session…" />
      )}
    </main>
  );
}
function AccountMenu({ member }: { member: Member["member"] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const name = member.name?.trim() || member.email?.split("@")[0] || "Member";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  async function logout() {
    setBusy(true);
    try {
      await request("auth/logout", "session", {});
    } catch (e) {
      if (!(e instanceof Expired)) {
        setBusy(false);
        setError(true);
        return;
      }
    }
    for (const key of ["returnTo", "quote", "supportRecord", "chatDraft"])
      sessionStorage.removeItem(key);
    location.replace("/login");
  }
  return (
    <>
      {error && <span role="alert">Sign out failed. Retry.</span>}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          className="account-trigger"
          disabled={busy}
          aria-label={"Account menu for " + name}
        >
          <span>{initials}</span>
          <ChevronDown />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="account-popover"
          align="end"
          sideOffset={8}
          collisionPadding={12}
        >
          <DropdownMenuLabel>
            <strong>{name}</strong>
            <span>{member.email || "No email on file"}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/dashboard">
              <LayoutDashboard />
              Dashboard
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/profile">
              <UserRound />
              My profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/support">
              <Headphones />
              Support
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={logout}>
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const activePage =
    path === "/"
      ? "home"
      : ["/plans", "/chat", "/login", "/register"].includes(path)
        ? path.slice(1)
        : "dashboard";
  const [proofs, setProofs] = useState<Proofs>({});
  function update(key: string, value?: CheckoutProof) {
    setProofs((prev) => ({ ...prev, [key]: value }));
  }
  const [profile, setProfile] = useState<Member | null>();
  const [checking, setChecking] = useState(false);
  const [locked, lock] = useState(false);
  const identity = useRef<string | null | undefined>(undefined);
  const [failure, fail] = useState("");
  const check = useRef<() => void>(() => {});
  const retry = () => check.current();
  useEffect(() => {
    let active = true;
    function updateSession(data: Member | null) {
      if (!active) return;
      const current = data?.member.email ?? data?.member.phone ?? null;
      const transition = sessionTransition(identity.current, current);
      if (transition !== "accept") {
        if (transition === "lock") {
          fail(
            "You’re still signed out. Sign in with the same account and check again.",
          );
          lock(true);
          return;
        }
        location.reload();
        return;
      }
      identity.current = current;
      lock(false);
      setProfile(data);
      fail("");
    }
    let loading = false;
    function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      setChecking(true);
      fail("");
      request("me/profile", "session")
        .then(updateSession)
        .catch((e) => {
          if (!active) return;
          if (e instanceof Expired) {
            updateSession(null);
          } else fail(e.message);
        })
        .finally(() => {
          loading = false;
          if (active) setChecking(false);
        });
    }
    check.current = refresh;
    refresh();
    // Do not keep idle sessions alive with background profile polling.
    let interacted = false;
    const activity = () => {
      interacted = true;
    };
    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    const timer = window.setInterval(() => {
      if (interacted) refresh();
      interacted = false;
    }, 120000);
    const expired = () => {
      if (identity.current) lock(true);
    };
    window.addEventListener("session-expired", expired);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      window.removeEventListener("session-expired", expired);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  useEffect(() => {
    if (path === "/support") check.current();
  }, [path]);
  return (
    <>
      {locked && (
        <main className="workspace" role="alert">
          <h2>Your session expired</h2>
          <p>
            Sign in with the same account in a new tab, then return here to
            continue your draft.
          </p>
          <a className="primary" href="/login" target="_blank" rel="noopener">
            Sign in
          </a>{" "}
          <button className="link" disabled={checking} onClick={retry}>
            {checking ? "Checking…" : "Check session"}
          </button>
          <div role="status">
            {checking ? (
              <Loader compact label="Checking your session…" />
            ) : (
              failure
            )}
          </div>
          <p>
            <a href="/login">Sign in here and discard this draft</a>
          </p>
        </main>
      )}
      <div
        className="app"
        hidden={locked}
        inert={locked}
        style={locked ? { display: "none" } : undefined}
      >
        <header>
          <Link href="/" className="brand">
            <Brand />
          </Link>
          <nav>
            {[
              ["home", "Home"],
              ["plans", "Plans"],
              ["chat", "Ask Setu"],
              ["dashboard", "Dashboard"],
            ].map(([id, title]) => (
              <Link
                key={id}
                aria-current={activePage === id ? "page" : undefined}
                href={id === "home" ? "/" : "/" + id}
              >
                {title}
              </Link>
            ))}
          </nav>
          <div className="actions">
            {profile ? (
              <AccountMenu member={profile.member} />
            ) : profile === undefined && failure ? (
              <button onClick={retry}>Retry session</button>
            ) : profile === undefined ? (
              <span
                className="account-loading"
                aria-label="Checking session"
                role="status"
              />
            ) : (
              <>
                <Link href="/login">Sign in</Link>
                <Link className="primary" href="/register">
                  Register
                </Link>
              </>
            )}
          </div>
        </header>
        <Session.Provider value={{ profile, failure, retry }}>
          <CheckoutContext.Provider value={{ proofs, update }}>
            {children}
          </CheckoutContext.Provider>
        </Session.Provider>
        <footer>
          <span>
            <Brand /> ·{" "}
            {process.env.NEXT_PUBLIC_RAZORPAY_LIVE_ENABLED === "true"
              ? "Live payments"
              : "Demo environment"}
          </span>
          <Link href="/support">Support</Link>
        </footer>
      </div>
    </>
  );
}
