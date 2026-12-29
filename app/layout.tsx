import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "./loading";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import Shell from "./Shell";

const siteUrl = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "https://surakshasetu.jgtumkar.in",
);

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: "SurakshaSetu · AI Health Insurance Copilot",
  description:
    "Compare health plans with cited policy clauses, manage enrollment and payments, and track claims in one portal.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "SurakshaSetu",
    locale: "en_IN",
    title: "SurakshaSetu · AI Health Insurance Copilot",
    description:
      "Compare health plans with cited policy clauses, manage enrollment and payments, and track claims in one portal.",
  },
  twitter: {
    card: "summary_large_image",
    title: "SurakshaSetu · AI Health Insurance Copilot",
    description:
      "Compare health plans with cited policy clauses, manage enrollment and payments, and track claims in one portal.",
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <Suspense fallback={<Loading />}>
          <Shell>{children}</Shell>
        </Suspense>
      </body>
    </html>
  );
}
