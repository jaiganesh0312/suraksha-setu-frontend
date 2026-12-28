"use client";
import { createContext, useContext, useEffect, useState, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  ChevronDown,
  Palette,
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
import Loader from "./Loader";
import type { Member } from "./Portal";
import { request, Expired } from "./api";

const themes = ["Evergreen", "Sandstone", "Forest", "Porcelain", "Graphite"];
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
function AccountMenu({
  member,
  theme,
}: {
  member: Member["member"];
  theme: number;
}) {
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
          data-theme={theme}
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
  const identity = useRef<string | null | undefined>(undefined);
  const [failure, fail] = useState("");
  const [preview, setPreview] = useState<number | null>(null);
  const check = useRef<() => void>(() => {});
  const retry = () => check.current();
  const [selected, setTheme] = useState<number>();
  const theme = selected ?? 3;
  useEffect(() => {
    const stored = Number(document.documentElement.dataset.theme);
    if (stored >= 0) requestAnimationFrame(() => setTheme(stored));
  }, []);
  useEffect(() => {
    let active = true;
    function updateSession(data: Member | null) {
      if (!active) return;
      const current = data?.member.email ?? data?.member.phone ?? null;
      if (identity.current !== undefined && identity.current !== current) {
        location.reload();
        return;
      }
      identity.current = current;
      setProfile(data);
      fail("");
    }
    let loading = false;
    function refresh() {
      if (loading || document.hidden) return;
      loading = true;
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
        });
    }
    check.current = refresh;
    if (identity.current === undefined || path === "/support") refresh();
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
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [path]);
  return (
    <div className="app" data-theme={preview ?? selected}>
      <header>
        <Link href="/" className="brand">
          <svg
            viewBox="0 0 44 36"
            width="40"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4"
          >
            <path d="M2 29Q22 -15 42 29M9 31Q22 1 35 31M16 33Q22 18 28 33" />
          </svg>
          SurakshaSetu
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
          <button
            className="palette-trigger"
            popoverTarget="palettes"
            aria-label={`Palette ${theme + 1}, ${themes[theme]}`}
          >
            <Palette />
          </button>
          <div
            id="palettes"
            popover="auto"
            onToggle={(e) => {
              if (e.currentTarget.matches(":not(:popover-open)"))
                setPreview(null);
            }}
          >
            {themes.map((name, i) => (
              <button
                key={name}
                className="option"
                data-theme={i}
                aria-pressed={theme === i}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setPreview(i);
                }}
                onPointerLeave={() => setPreview(null)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible")) setPreview(i);
                }}
                onBlur={() => setPreview(null)}
                onClick={(e) => {
                  setTheme(i);
                  setPreview(null);
                  e.currentTarget.parentElement?.hidePopover();
                  localStorage.setItem("palette", name);
                }}
              >
                <i />
                {i + 1} · {name}
                {theme === i && <Check />}
              </button>
            ))}
          </div>
          {profile ? (
            <AccountMenu member={profile.member} theme={theme} />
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
          SurakshaSetu ·{" "}
          {process.env.NEXT_PUBLIC_RAZORPAY_LIVE_ENABLED === "true"
            ? "Live payments"
            : "Demo environment"}
        </span>
        <Link href="/support">Support</Link>
      </footer>
    </div>
  );
}
