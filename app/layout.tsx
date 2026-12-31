import type { Metadata, Viewport } from "next";
import { Jost } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

const jost = Jost({ subsets: ["latin", "latin-ext"], variable: "--font-jost" });

export const metadata: Metadata = {
  title: "Twill",
  description: "A catalog of the clothes you own.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1d3167" },
    { media: "(prefers-color-scheme: dark)", color: "#17244a" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // A page built ahead of time has no nonce, so its scripts would be blocked.
  await connection();
  return (
    <html lang="en" className={jost.variable}>
      <body>{children}</body>
    </html>
  );
}
