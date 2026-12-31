import type { Metadata, Viewport } from "next";
import { Jost } from "next/font/google";
import { headers } from "next/headers";
import Script from "next/script";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { umamiConfig } from "@/lib/umami";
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
  const umami = umamiConfig();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className={jost.variable}>
      <body>
        {children}
        {umami && (
          <Script
            src={`${umami.hostUrl}/script.js`}
            data-website-id={umami.websiteId}
            data-host-url={umami.hostUrl}
            // The catalog's search is in the URL, and what someone searches for is private.
            data-exclude-search="true"
            nonce={nonce}
          />
        )}
      </body>
    </html>
  );
}
