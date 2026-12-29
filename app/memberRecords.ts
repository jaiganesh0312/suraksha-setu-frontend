import { useRef, useState, useEffect } from "react";
import { request, MissingRecord, Expired, notifyExpiry } from "./api";

import type { Member } from "./Portal";

export type Payment = {
  plan_name: string;
  id: string;
  policy_id: string;
  amount: number;
  status: string;
  paid_on: string | null;
  installment_no: number;
};

export type Records = {
  tickets: Member["tickets"];
  unavailable: string[];
  reviews: {
    reference: string;
    payment_id: string;
    amount_minor: number;
    currency: string;
    received_at: string;
    status: "review" | "refunded";
    reason: string;
    ticket_id: string;
    plan: string | null;
    policy: string;
  }[];
  pending: {
    ticket?: string;
    reference: string;
    paid_at?: number;
    plan: string | null;
    policy: string;
    amount: number;
  }[];
  policies: {
    id: string;
    plan_id: string;
    plan_name: string;
    status: string;
    start_date: string;
    end_date: string;
    sum_insured: number;
    premium: number;
    frequency: string;
    wording_version: string;
  }[];
  claims: {
    id: string;
    policy_id: string;
    billed: number;
    approved: number | null;
    status: string;
    admitted_on: string;
    note: string;
  }[];
  payments: Payment[];
  summaries: {
    frequency: string;
    policy_id: string;
    paid_installments: number;
    total_installments: number;
    remaining_installments: number;
    outstanding: number;
    due_now: number;
    overdue: number;
    next_due_date: string;
    next_amount: number;
    installments: {
      number: number;
      due_date: string;
      amount: number;
      paid: number;
      balance: number;
      status: string;
      overdue: boolean;
    }[];
  }[];
};

const endpoints = {
  tickets: ["profile", "tickets"],
  pending: ["checkout/pending", "payment status"],
  policies: ["policy", "policy details"],
  installments: ["payments/summary", "installment schedule"],
  payments: ["payments/history", "payment history"],
  claims: ["claims", "claims"],
} as const;
type Resource = keyof typeof endpoints;
const pages: Record<string, Resource[]> = {
  payment: ["payments"],
  policies: ["pending", "policies", "installments"],
  profile: ["pending", "policies"],
  plans: ["pending", "policies"],
  claims: ["claims", "policies"],
  installments: ["pending", "policies", "installments"],
  payments: ["pending", "policies", "payments"],
  support: ["tickets", "pending", "policies", "claims", "payments"],
};
export function useMemberRecords(
  page: string,
  enabled: boolean,
  paymentId?: string,
) {
  const [data, setData] = useState<Partial<Records>>({});
  const [errors, setErrors] = useState<Resource[]>([]);
  const [loadingMore, setLoadingMore] = useState<
    Partial<Record<Resource, boolean>>
  >({});
  const [offsets, setOffsets] = useState<Partial<Record<Resource, number>>>({});
  const more = useRef<(id: Resource, offset: number) => void>(() => {});
  const load = useRef<(keys: Resource[]) => void>(() => {});
  useEffect(() => {
    if (!enabled) return;
    const resources = pages[page];
    let active = true;
    let pending: Records["pending"] = [];
    const versions = new Map<Resource, number>();
    let timer: number | undefined;
    function schedule() {
      clearTimeout(timer);
      if (active && pending.length && !document.hidden)
        timer = window.setTimeout(() => fetchRecord("pending"), 15000);
    }
    function visible() {
      clearTimeout(timer);
      if (!document.hidden && pending.length) fetchRecord("pending");
    }
    async function fetchRecord(id: Resource, offset = 0): Promise<void> {
      const version = (versions.get(id) ?? 0) + 1;
      versions.set(id, version);
      if (offset) setLoadingMore((prev) => ({ ...prev, [id]: true }));
      try {
        const path =
          id === "payments" && paymentId
            ? "me/payments/" + encodeURIComponent(paymentId)
            : "me/" + endpoints[id][0] + (offset ? "?offset=" + offset : "");
        const result = await request(path, "session");
        if (!active || versions.get(id) !== version) return;
        if (id === "pending") {
          result.unavailable ??= [];
          const finished = pending.some(
            (old) =>
              !result.pending.some(
                (item: Records["pending"][number]) =>
                  item.reference === old.reference,
              ),
          );
          // Keep the old payment locked until its updated schedule is available.
          if (finished) {
            await refresh(["policies", "installments", "payments"]);
            if (!active || versions.get(id) !== version) return;
          }
          pending = result.pending;
        }
        if (id === "payments" && paymentId) {
          setData({ payments: result.payment ? [result.payment] : [] });
          setErrors([]);
          return;
        }
        const { next_offset, ...fields } = result;
        if (id === "tickets") delete fields.member;
        if (Object.values(fields).some((value) => !Array.isArray(value)))
          throw new Error("Invalid records.");
        setOffsets((prev) => ({ ...prev, [id]: next_offset }));
        setData((prev) => {
          if (!offset) return { ...prev, ...fields };
          const next = { ...prev };
          for (const key of Object.keys(fields) as (keyof Records)[]) {
            Object.assign(next, {
              [key]: [...(prev[key] ?? []), ...fields[key]],
            });
          }
          return next;
        });
        setErrors((prev) =>
          prev.includes(id) ? prev.filter((key) => key !== id) : prev,
        );
      } catch (e) {
        if (!active || versions.get(id) !== version) return;
        if (paymentId && e instanceof MissingRecord) {
          setData({ payments: [] });
          setErrors([]);
          return;
        }
        if (e instanceof Expired) notifyExpiry();
        setErrors((prev) => (prev.includes(id) ? prev : [...prev, id]));
      } finally {
        if (active && versions.get(id) === version)
          setLoadingMore((prev) =>
            prev[id] ? { ...prev, [id]: false } : prev,
          );
        if (id === "pending" && versions.get(id) === version) schedule();
      }
    }
    function refresh(keys: Resource[]) {
      return Promise.all(
        keys
          .filter((key) => resources.includes(key))
          .map((key) => fetchRecord(key)),
      );
    }
    more.current = fetchRecord;
    load.current = refresh;
    refresh(resources);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [page, enabled, paymentId]);
  return {
    data,
    errors,
    nextPages: pages[page].flatMap((id) => {
      const offset = offsets[id];
      return offset
        ? [
            {
              loadingMore: !!loadingMore[id],
              label: endpoints[id][1],
              load: () => more.current(id, offset),
            },
          ]
        : [];
    }),
    errorText: errors.map((k) => endpoints[k][1]).join(", "),
    retry: () => load.current(errors),
    refreshClaims: () => load.current(["claims"]),
    refreshStatus: () => load.current(["pending"]),
    refreshPayments: () =>
      load.current(["pending", "policies", "installments", "payments"]),
  };
}
