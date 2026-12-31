"use client";

import { captureException } from "@sentry/nextjs";
import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    // An error with a digest came from the server, which has reported it already.
    if (!error.digest) captureException(error);
  }, [error]);

  return (
    <main className="wrap empty" role="alert">
      <h1>Something went wrong</h1>
      <p>Your clothes are safe. Try again in a moment.</p>
      {error.digest && <p>Error code: {error.digest}</p>}
      <button type="button" className="secondary" onClick={() => retry()}>
        Try again
      </button>
    </main>
  );
}
