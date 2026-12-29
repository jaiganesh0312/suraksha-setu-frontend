"use client";
import { CheckoutContext } from "./Shell";
import { useContext, useState, useEffect, useRef, useEffectEvent } from "react";
import Link from "next/link";
import { Expired, notifyExpiry, money, request } from "./api";
import Loader from "./Loader";

const live = process.env.NEXT_PUBLIC_RAZORPAY_LIVE_ENABLED === "true";

type Proof = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};
type Order = {
  key: string;
  receipt: string;
  order_id: string;
  amount: number;
  currency: string;
  description: string;
};
type Options = Omit<Order, "receipt"> & {
  name: string;
  image: string;
  theme: { color: string };
  handler: (proof: Proof) => void;
  modal: { ondismiss: () => void };
};
declare global {
  interface Window {
    Razorpay?: new (options: Options) => {
      open: () => void;
      close: () => void;
      on: (event: "payment.failed", handle: () => void) => void;
    };
  }
}

let loading: Promise<void> | undefined;
async function loadCheckout() {
  if (window.Razorpay) return;
  if (!loading)
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      const fail = () => {
        script.remove();
        loading = undefined;
        reject(
          new Error(
            "Razorpay could not load. Check your connection and retry.",
          ),
        );
      };
      const timer = setTimeout(fail, 15000);
      script.onload = () => {
        clearTimeout(timer);
        if (window.Razorpay) resolve();
        else fail();
      };
      script.onerror = () => {
        clearTimeout(timer);
        fail();
      };
      document.head.appendChild(script);
    });
  await loading;
}

type Phase =
  | "ready"
  | "opening"
  | "verifying"
  | "pending"
  | "review"
  | "paid"
  | "unconfirmed";
export default function Pay({
  installment,
  order,
  amount,
  onPaid,
  onPending,
  onRefresh,
}: {
  installment?: { number: number; due: string; advance: boolean };
  order: object;
  amount: number;
  onPaid?: (reference: string) => void;
  onPending?: () => void;
  onRefresh: () => void;
}) {
  const [confirmed, confirmEarly] = useState(false);
  const { proofs, update } = useContext(CheckoutContext);
  const key = JSON.stringify(order);
  const payment = proofs[key];
  const [step, setPhase] = useState<Phase>("ready");
  const phase = step === "ready" && payment ? "verifying" : step;
  const [error, setError] = useState("");

  const activeCheckout = useRef<{ close: () => void } | null>(null);
  const generation = useRef(0);
  const resolved = useEffectEvent(
    (paid: boolean, reference: string, review = false) => {
      if (review) update(key);
      if (paid) {
        update(key);
        onPaid?.(reference);
      } else onPending?.();
    },
  );
  // React Activity stops effects on hidden routes. Resume verification from
  // the retained proof and invalidate any unfinished checkout preparation.
  useEffect(
    () => () => {
      generation.current++;
      activeCheckout.current?.close();
      activeCheckout.current = null;
      setPhase((current) => (current === "opening" ? "ready" : current));
    },
    [],
  );
  useEffect(() => {
    if (phase !== "verifying" || !payment) return;
    let cancelled = false;
    let timer: number | undefined;
    async function verify(attempt: number) {
      try {
        const result = await request("me/checkout/verify", "session", payment!);
        if (cancelled) return;
        if (result.review) {
          setPhase("review");
          resolved(false, payment!.receipt, true);
          return;
        }
        if (!result.paid && attempt < 4) {
          timer = window.setTimeout(() => verify(attempt + 1), 1800);
          return;
        }
        setPhase(result.paid ? "paid" : "pending");
        resolved(result.paid, payment!.receipt);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof Expired) notifyExpiry();
        setPhase("unconfirmed");
        resolved(false, payment!.receipt);
      }
    }
    void verify(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phase, payment]);
  // A signed capture can reach the ledger before (or without) the SDK callback.
  const [openedReceipt, setOpenedReceipt] = useState("");
  const watched =
    phase === "opening"
      ? openedReceipt
      : phase === "pending" || phase === "unconfirmed"
        ? payment?.receipt
        : undefined;
  useEffect(() => {
    if (!watched) return;
    const receipt = watched;
    const attempt = generation.current;
    const controller = new AbortController();
    const current = () =>
      !controller.signal.aborted &&
      attempt === generation.current &&
      (phase !== "opening" || activeCheckout.current !== null);
    let timer: number;
    async function check(remaining: number) {
      if (!current()) return;
      try {
        const { payment: record } = await request(
          "me/payments/" + encodeURIComponent(receipt),
          "session",
          undefined,
          undefined,
          controller.signal,
        );
        if (!current()) return;
        if (
          record?.id === receipt &&
          record.status === "paid" &&
          record.amount === amount
        ) {
          generation.current++;
          const checkout = activeCheckout.current;
          activeCheckout.current = null;
          setPhase("paid");
          resolved(true, receipt);
          checkout?.close();
          return;
        }
      } catch (error) {
        if (!current()) return;
        if (error instanceof Expired) {
          notifyExpiry();
          return;
        }
        // The ledger returns 404 until the webhook is applied.
      }
      if (remaining > 1)
        timer = window.setTimeout(() => check(remaining - 1), 5000);
    }
    timer = window.setTimeout(() => check(24), 8000);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [watched, phase, amount]);

  async function open() {
    setOpenedReceipt("");
    const attempt = ++generation.current;
    setPhase("opening");
    setError("");
    try {
      await loadCheckout();
      if (attempt !== generation.current) return;
      const { receipt, ...options }: Order = await request(
        "me/checkout",
        "session",
        order,
      );
      if (attempt !== generation.current) return;
      if (!options.key.startsWith(live ? "rzp_live_" : "rzp_test_"))
        throw new Error(
          "The checkout mode does not match this site. No payment was taken.",
        );
      if (
        options.amount !== Math.round(amount * 100) ||
        options.currency !== "INR"
      )
        throw new Error("Payment details changed. Refresh before continuing.");
      if (!window.Razorpay) throw new Error("Checkout unavailable.");
      const checkout = new window.Razorpay({
        ...options,
        name: "SurakshaSetu",
        image:
          process.env.NEXT_PUBLIC_RAZORPAY_LOGO_URL ??
          new URL("/suraksha-setu.png", location.origin).href,
        theme: { color: "#141B2D" },
        handler: ({
          razorpay_payment_id,
          razorpay_order_id,
          razorpay_signature,
        }) => {
          if (
            attempt !== generation.current ||
            activeCheckout.current !== checkout
          )
            return;
          activeCheckout.current = null;
          update(key, {
            receipt,
            razorpay_payment_id,
            razorpay_order_id,
            razorpay_signature,
          });
          setPhase("verifying");
        },
        modal: {
          ondismiss: () => {
            if (attempt !== generation.current) return;
            activeCheckout.current = null;
            setPhase((current) => (current === "opening" ? "ready" : current));
          },
        },
      });
      activeCheckout.current = checkout;
      checkout.on("payment.failed", () => {
        if (
          attempt !== generation.current ||
          activeCheckout.current !== checkout
        )
          return;
        activeCheckout.current = null;
        checkout.close();
        setPhase("ready");
        setError("Payment failed. Check payment history before trying again.");
        onRefresh();
      });
      setOpenedReceipt(receipt);
      checkout.open();
    } catch (e) {
      if (attempt !== generation.current) return;
      if (e instanceof Expired) notifyExpiry();
      setPhase("ready");
      setError((e as Error).message);
    }
  }
  return (
    <div className="payment-action" aria-live="polite">
      {phase === "ready" && installment && (
        <p>
          Installment {installment.number} · Due {installment.due}
        </p>
      )}
      {phase === "ready" && installment?.advance && !confirmed ? (
        <button className="link" onClick={() => confirmEarly(true)}>
          Pay early · {money(amount)}
        </button>
      ) : phase === "ready" ? (
        <>
          {installment?.advance && (
            <p>
              Nothing is due now. Pay installment {installment.number} ahead of
              schedule?{" "}
              <button className="link" onClick={() => confirmEarly(false)}>
                Cancel
              </button>
            </p>
          )}
          <button type="button" className="primary" onClick={open}>
            {installment?.advance ? "Confirm early payment" : "Pay"}{" "}
            {money(amount)} · {live ? "Razorpay live payment" : "Razorpay test"}
          </button>
        </>
      ) : phase === "opening" || phase === "verifying" ? (
        <>
          <Loader
            compact
            label={
              phase === "opening" ? "Opening checkout…" : "Confirming payment…"
            }
          />
          {phase === "opening" && (
            <button
              type="button"
              className="link"
              onClick={() => {
                generation.current++;
                activeCheckout.current?.close();
                activeCheckout.current = null;
                setPhase("ready");
                onRefresh();
              }}
            >
              Cancel checkout
            </button>
          )}
        </>
      ) : phase === "review" ? (
        <>
          <p>Payment received and sent for review. Do not pay again.</p>
          <Link href="/payments">View receipt and support request</Link>
        </>
      ) : phase === "paid" ? (
        <>
          <p>Payment confirmed · {money(amount)}</p>
          <Link href="/payments">View payment history</Link>
        </>
      ) : (
        <>
          <p>
            {phase === "pending"
              ? "Payment received. We’re updating your account."
              : "We couldn’t verify this payment."}{" "}
            Do not pay again. Check your payment status below.
          </p>
          <button className="link" onClick={() => setPhase("verifying")}>
            Check status
          </button>
          <Link href="/payments">Payment history</Link>
        </>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            className="link"
            onClick={() => {
              setError("");
              onRefresh();
            }}
          >
            Refresh details
          </button>
        </p>
      )}
    </div>
  );
}
