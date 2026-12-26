"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Expired, signInAgain, money, request } from "./api";
import Loader from "./Loader";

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
    Razorpay?: new (options: Options) => { open: () => void };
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
      script.onload = () => (window.Razorpay ? resolve() : fail());
      script.onerror = fail;
      document.head.appendChild(script);
    });
  await loading;
}

type Phase =
  | "ready"
  | "opening"
  | "verifying"
  | "pending"
  | "paid"
  | "unconfirmed";
export default function Pay({
  installment,
  order,
  amount,
  onPaid,
  onPending,
}: {
  installment?: { number: number; due: string; advance: boolean };
  order: object;
  amount: number;
  onPaid?: (reference: string) => void;
  onPending?: () => void;
}) {
  const [confirmed, confirmEarly] = useState(false);
  const [phase, setPhase] = useState<Phase>("ready");
  const [error, setError] = useState("");
  const proof = useRef<(Proof & { receipt: string }) | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function confirm() {
    setPhase("verifying");
    setError("");
    try {
      for (let i = 0; i < 5; i++) {
        if (i) await new Promise((resolve) => setTimeout(resolve, 1800));
        if (!active.current) return;
        const result = await request(
          "me/checkout/verify",
          "session",
          proof.current!,
        );
        if (!active.current) return;
        if (result.paid) {
          setPhase("paid");
          onPaid?.(proof.current!.receipt);
          return;
        }
      }
      setPhase("pending");
      onPending?.();
    } catch (e) {
      if (!active.current) return;
      if (e instanceof Expired) return signInAgain();
      setPhase("unconfirmed");
      onPending?.();
    }
  }
  async function open() {
    setPhase("opening");
    setError("");
    try {
      await loadCheckout();
      const { receipt, ...options }: Order = await request(
        "me/checkout",
        "session",
        order,
      );
      if (!active.current) return;
      if (
        options.amount !== amount * 100 ||
        options.currency !== "INR" ||
        !options.key.startsWith("rzp_test_")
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
          proof.current = {
            receipt,
            razorpay_payment_id,
            razorpay_order_id,
            razorpay_signature,
          };
          void confirm();
        },
        modal: {
          ondismiss: () => {
            if (!proof.current) setPhase("ready");
          },
        },
      });
      checkout.open();
    } catch (e) {
      if (e instanceof Expired) return signInAgain();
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
            {money(amount)} · Razorpay test
          </button>
        </>
      ) : phase === "opening" || phase === "verifying" ? (
        <Loader
          compact
          label={
            phase === "opening" ? "Opening checkout…" : "Confirming payment…"
          }
        />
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
          <button className="link" onClick={confirm}>
            Check status
          </button>
          <Link href="/payments">Payment history</Link>
        </>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <button className="link" onClick={() => location.reload()}>
            Refresh details
          </button>
        </p>
      )}
    </div>
  );
}
