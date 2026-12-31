import { isIPv6 } from "node:net";

/**
 * The address to rate-limit, from the X-Forwarded-For header. A reverse proxy appends the
 * address it saw, so only the last entry can be trusted. Next.js fills the header in when
 * there is no proxy, but a client that connects directly can then send its own.
 */
export function clientIp(forwardedFor: string | null) {
  const address = forwardedFor?.split(",").at(-1)?.trim().toLowerCase() || "unknown";
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (mapped) return mapped[1];
  if (!isIPv6(address)) return address;

  // One client usually holds a whole /64, so its first four groups identify it.
  const [head, tail] = address.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(":") : [];
    groups.push(...Array(Math.max(0, 8 - groups.length - rest.length)).fill("0"), ...rest);
  }
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":")}::/64`;
}
