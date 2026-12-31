import "server-only";
import { lookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { pipeline, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

// The server fetches links that users type, so it must never reach this computer or its network.

/** A failure with a message that is safe to show to the user. */
export class ImportError extends Error {}

const reserved = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  reserved.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const) {
  reserved.addSubnet(address, prefix, "ipv6");
}

// Only global unicast IPv6 is allowed, which leaves out loopback, local and IPv4-mapped addresses.
const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");

function isPublic(address: string) {
  if (isIP(address) === 4) return !reserved.check(address, "ipv4");
  return globalIpv6.check(address, "ipv6") && !reserved.check(address, "ipv6");
}

const refused = () => new ImportError("That link points to a private address.");

// Checking the addresses that the connection will use stops a name from resolving differently after a check.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "");
    if (!addresses.every(({ address }) => isPublic(address))) return callback(refused(), "");
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

function parseLink(link: string, base?: URL) {
  const url = URL.parse(link, base);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
    throw new ImportError("Enter a link that starts with http:// or https://.");
  }
  if (url.username || url.password || !["", "80", "443"].includes(url.port)) {
    throw new ImportError("That kind of link isn't supported.");
  }
  // Connections to an IP address skip the lookup, so check it here.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublic(host)) throw refused();
  return url;
}

function get(url: URL, signal: AbortSignal) {
  return new Promise<IncomingMessage>((resolve, reject) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    send(url, {
      // A new connection each time, so that every one goes through the lookup.
      agent: false,
      lookup: publicLookup,
      signal,
      headers: {
        Accept: "text/html,image/webp,image/*;q=0.9,*/*;q=0.5",
        "Accept-Encoding": "gzip, deflate, br",
        "User-Agent": "Mozilla/5.0 (compatible; Twill/1.0)",
      },
    })
      .on("response", resolve)
      .on("error", reject)
      .end();
  });
}

function decompressed(response: IncomingMessage): Readable {
  const encoding = response.headers["content-encoding"];
  const decoder =
    encoding === "gzip"
      ? createGunzip()
      : encoding === "br"
        ? createBrotliDecompress()
        : encoding === "deflate"
          ? createInflate()
          : null;
  // Errors reach whoever reads the decoder.
  return decoder ? pipeline(response, decoder, () => {}) : response;
}

async function read(response: IncomingMessage, limit: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of decompressed(response)) {
    size += chunk.length;
    if (size > limit) throw new ImportError("That link is too large to import.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function download(link: string, limits: { image: number; page: number }) {
  const signal = AbortSignal.timeout(10_000);
  let url = parseLink(link.trim());

  for (let redirects = 0; redirects <= 5; redirects++) {
    const response = await get(url, signal);
    try {
      const status = response.statusCode ?? 0;
      if (status >= 300 && status < 400 && response.headers.location) {
        url = parseLink(response.headers.location, url);
        continue;
      }
      if (status !== 200) {
        throw new ImportError(`The site refused the request (${status}). Copy the image address, or upload the photo.`);
      }
      const type = response.headers["content-type"]?.toLowerCase() ?? "";
      const body = await read(response, type.startsWith("image/") ? limits.image : limits.page);
      return { body, type, url: url.href };
    } finally {
      response.destroy();
    }
  }
  throw new ImportError("That link redirects too many times.");
}
