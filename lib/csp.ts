export function contentSecurityPolicy(nonce: string, isDev: boolean, analyticsOrigin?: string) {
  return [
    "default-src 'self'",
    // Umami sends page views to its own domain. 'strict-dynamic' already covers its script.
    `connect-src 'self'${analyticsOrigin ? ` ${analyticsOrigin}` : ""}`,
    // React needs eval to report errors in development.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Photos found on a shop's page are shown straight from the shop.
    "img-src 'self' blob: https: http:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
