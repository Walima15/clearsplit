import { Suspense } from "react";
import { PayPageClient } from "@/components/PayPageClient";

export default function PayPage() {
  return (
    <Suspense fallback={<section className="card p-6 text-sm text-muted">Loading checkout…</section>}>
      <PayPageClient />
    </Suspense>
  );
}
