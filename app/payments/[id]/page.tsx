import { Suspense } from "react";
import Loading from "../../loading";
import Portal from "../../Portal";

export const metadata = { title: "Payment details · SurakshaSetu" };

type PaymentRoute = { params: Promise<{ id: string }> };

export default function Page({ params }: PaymentRoute) {
  return (
    <Suspense fallback={<Loading />}>
      <PaymentRecord params={params} />
    </Suspense>
  );
}

async function PaymentRecord({ params }: PaymentRoute) {
  const { id } = await params;
  return <Portal key={id} page="payment" paymentId={id} />;
}
