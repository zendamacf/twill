import { type NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "@/lib/csp";
import { umamiConfig } from "@/lib/umami";

// Each page gets its own nonce. Next.js reads it from the request and adds it to its scripts.
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development", umamiConfig()?.origin);

  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  // For the layout, which adds scripts of its own.
  headers.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = { matcher: "/((?!_next/static|icon.svg).*)" };
