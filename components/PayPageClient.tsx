"use client";

import { useSearchParams } from "next/navigation";
import { PayCheckout } from "./PayCheckout";

export function PayPageClient() {
  const params = useSearchParams();
  return <PayCheckout data={params.get("data") ?? undefined} />;
}
