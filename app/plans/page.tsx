import { Suspense } from "react";
import Loading from "../loading";
import Account from "../Account";
export const metadata = { title: "Explore plans · SurakshaSetu" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Account />
    </Suspense>
  );
}
