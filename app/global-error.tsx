"use client";

import "./globals.css";
import ErrorPage from "./error";

// Replaces the root layout when the layout itself fails.
export default function GlobalError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
