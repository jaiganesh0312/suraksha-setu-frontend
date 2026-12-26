import { useEffect, useState } from "react";
import { request } from "./api";
import Loader from "./Loader";

type Plan = {
  id: string;
  name: string;
  si: number;
  copay: number;
  ped: number;
  maternity: number;
  room: string;
  ambulance: number;
  min_age: number;
  max_age: number;
  prices: Record<number, Record<string, number>>;
};
export function useCatalog() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [failed, fail] = useState(false);
  const [version, refresh] = useState(0);
  const retry = () => {
    fail(false);
    refresh((n) => n + 1);
  };
  useEffect(() => {
    let active = true;
    request("plans")
      .then((result) => {
        if (!active) return;
        if (!result.plans?.length) throw new Error();
        setPlans(result.plans);
        fail(false);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [version]);
  return {
    plans,
    retry,
    status: failed ? (
      <p role="alert">
        We couldn’t load current premiums.{" "}
        <button onClick={retry}>Retry</button>
      </p>
    ) : !plans.length ? (
      <Loader label="Loading current premiums…" />
    ) : null,
  };
}
