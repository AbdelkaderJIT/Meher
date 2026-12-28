import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Planification des chaudières", template: "%s · Planification des chaudières" },
  robots: { index: false, follow: false },
};

export default function LayoutRacine({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
