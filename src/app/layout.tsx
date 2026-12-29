import type { Metadata } from "next";
import { Barlow } from "next/font/google";
import "./globals.css";

// Downloaded when the app is built, then served by the app itself.
const police = Barlow({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--police" });

export const metadata: Metadata = {
  title: { default: "Production chaudières", template: "%s · Production chaudières" },
  robots: { index: false, follow: false },
};

export default function LayoutRacine({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={police.variable}>
      <body>{children}</body>
    </html>
  );
}
