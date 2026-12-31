/**
 * The Umami tracker's settings, or null when analytics are off. Read while the app runs, so that
 * one built image works for any server.
 */
export function umamiConfig() {
  const websiteId = process.env.UMAMI_WEBSITE_ID?.trim();
  const url = URL.parse(process.env.UMAMI_HOST_URL?.trim() ?? "");
  if (!websiteId || (url?.protocol !== "https:" && url?.protocol !== "http:")) return null;

  // Umami can be served under a path, which its script and API addresses keep.
  const hostUrl = `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  return { websiteId, hostUrl, origin: url.origin };
}
