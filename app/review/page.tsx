import { Suspense } from "react";
import Loading from "../loading";
import { ReviewDesk } from "../ClaimDesk";
export const metadata = { title: "Claim review · SurakshaSetu" };
export default function Review() {
  return (
    <Suspense fallback={<Loading />}>
      <ReviewDesk />
    </Suspense>
  );
}
