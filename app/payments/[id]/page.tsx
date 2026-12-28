import Portal from "../../Portal";

export const metadata = { title: "Payment details · SurakshaSetu" };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Portal key={id} page="payment" paymentId={id} />;
}
