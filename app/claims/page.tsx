import { Suspense } from "react";
import Loading from "../loading";
import Portal from "../Portal";
export const metadata = { title: "Claims · SurakshaSetu" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Portal page="claims" />
    </Suspense>
  );
}
