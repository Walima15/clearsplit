"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCode({ value, label }: { value: string; label: string }) {
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(value, {
      type: "svg",
      margin: 1,
      width: 176,
      color: { dark: "#0B1220", light: "#FFFFFF" },
    })
      .then((markup) => {
        if (!cancelled) setSvg(markup);
      })
      .catch(() => {
        if (!cancelled) setSvg("");
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <div
        className="rounded-xl border border-line bg-white p-2"
        aria-label={label}
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
