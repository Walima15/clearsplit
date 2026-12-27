import type { Metadata } from "next";
import { IBM_Plex_Mono, Schibsted_Grotesk } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { Providers } from "@/components/Providers";
import "./globals.css";

const schibsted = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-schibsted",
});

const plex = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://clearsplit.apps.grok.bot"),
  title: "ClearSplit — USDC invoices and split-pay on Base",
  description:
    "Collect USDC on Base, split one payment across a team, and settle non-custodially with ERC-8021 Builder Code attribution.",
  applicationName: "ClearSplit",
  icons: { icon: "/favicon.svg" },
  openGraph: {
    title: "ClearSplit — USDC invoices and split-pay on Base",
    description:
      "Institutional USDC invoicing, multi-recipient split-pay, and machine-payable x402 APIs on Base.",
    url: "https://clearsplit.apps.grok.bot",
    siteName: "ClearSplit",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary",
    title: "ClearSplit — USDC invoices and split-pay on Base",
    description:
      "Collect USDC on Base, split one payment across a team, and settle non-custodially.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${schibsted.variable} ${plex.variable} antialiased`}>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
