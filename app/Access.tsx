"use client";
import Brand from "./Brand";
import { useState, useEffect } from "react";
import { returnDestination, request, RateLimited } from "./api";
import { useSession, SessionStatus } from "./Shell";
import Loader from "./Loader";
import Link from "next/link";
import Bridge from "./Bridge";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { REGEXP_ONLY_DIGITS } from "input-otp";
export default function Access({ register }: { register: boolean }) {
  const { profile } = useSession();
  useEffect(() => {
    if (profile) location.replace(returnDestination());
  }, [profile]);
  if (profile === undefined) return <SessionStatus />;
  if (profile)
    return (
      <main>
        <Loader label="Opening your account…" />
      </main>
    );
  return <AccessForm register={register} />;
}
function AccessForm({ register }: { register: boolean }) {
  const [sent, setSent] = useState(false),
    [email, setEmail] = useState(""),
    [notice, setNotice] = useState(""),
    [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  async function submit(resend = false) {
    if ((resend || !sent) && wait) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!sent || resend) {
        await request("auth/email/otp", "", { email });
        setWait(60);
        setSent(true);
        setCode("");
        if (resend) setNotice("A new code has been sent.");
      } else {
        await request("auth/email/access", "", {
          email,
          name,
          code,
          mode: register ? "register" : "login",
        });
        location.replace(returnDestination());
      }
    } catch (e) {
      if (e instanceof RateLimited) setWait(e.seconds);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="access">
      <section>
        <Brand />
        <h2>
          Manage your
          <br />
          <em>health cover.</em>
        </h2>
        <Bridge />
        <p>
          Review your benefits, see when your next payment is due and track
          claims from your dashboard.
        </p>
      </section>
      <form
        key={sent ? "code" : "details"}
        className={sent ? "verification" : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <small>
          Step {sent ? "2" : "1"} of 2 ·{" "}
          {sent ? "Verification" : "Your details"}
        </small>
        <h2>
          {sent
            ? "Verify your email"
            : register
              ? "Create your account"
              : "Sign in"}
        </h2>
        <p>
          {sent
            ? "Use the six-digit code for " +
              email +
              ". It expires in five minutes."
            : "Enter your email to receive a one-time code."}
        </p>
        {register && !sent && (
          <label>
            Full name
            <Input
              required
              maxLength={80}
              pattern=".*\S.*"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {sent ? (
          <>
            <label htmlFor="code">One-time code</label>
            <InputOTP
              id="code"
              autoFocus
              required
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={setCode}
              containerClassName="otp-control"
              pasteTransformer={(text) => text.replace(/[^0-9]/g, "")}
            >
              <InputOTPGroup>
                {Array.from({ length: 6 }, (_, i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <div className="otp-actions">
              <Button
                variant="link"
                type="button"
                disabled={busy || wait > 0}
                onClick={() => submit(true)}
              >
                {wait ? "Resend in " + wait + "s" : "Resend code"}
              </Button>
              <Button
                type="button"
                variant="link"
                disabled={busy}
                onClick={() => {
                  setWait(0);
                  setSent(false);
                  setCode("");
                  setError("");
                  setNotice("");
                }}
              >
                Change email
              </Button>
            </div>
          </>
        ) : (
          <label>
            Email address
            <Input
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        <Button
          type="submit"
          className="primary"
          disabled={busy || (sent ? code.length !== 6 : wait > 0)}
        >
          {busy ? (
            <Loader compact label={sent ? "Verifying…" : "Requesting code…"} />
          ) : sent ? (
            register ? (
              "Verify and register"
            ) : (
              "Verify and sign in"
            )
          ) : wait ? (
            "Request in " + wait + "s"
          ) : (
            "Request code"
          )}
        </Button>
        <Button
          variant="link"
          type="button"
          onClick={(e) => {
            if (e.currentTarget.form?.reportValidity()) {
              setSent(true);
              setError("");
            }
          }}
          disabled={busy}
          hidden={sent}
        >
          Already have a code?
        </Button>
        <p>
          <Link href={register ? "/login" : "/register"}>
            {register ? "Already registered? Sign in" : "New here? Register"}
          </Link>
        </p>
      </form>
    </main>
  );
}
