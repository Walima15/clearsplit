import { PayCheckout } from "@/components/PayCheckout";

export default async function PayInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PayCheckout invoiceId={id} />;
}
