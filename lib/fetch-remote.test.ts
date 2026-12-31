import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { download, ImportError } from "./fetch-remote";

// No test touches the network. The fake request still resolves names through the lookup it is given.
const network = vi.hoisted(() => ({
  addresses: {} as Record<string, string[]>,
  replies: [] as { status?: number; headers?: Record<string, string>; body?: string | Buffer }[],
  requested: [] as string[],
}));

vi.mock("node:dns", () => ({
  lookup: (hostname: string, _: unknown, callback: (error: Error | null, result: unknown) => void) => {
    const found = network.addresses[hostname];
    if (!found) return callback(new Error("ENOTFOUND"), []);
    callback(
      null,
      found.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })),
    );
  },
}));

function fakeRequest(url: URL, options: { lookup: (...args: unknown[]) => void }) {
  const request = Object.assign(new EventEmitter(), {
    end() {
      const respond = (error: Error | null) => {
        if (error) return request.emit("error", error);
        network.requested.push(url.href);
        const reply = network.replies.shift() ?? {};
        request.emit(
          "response",
          Object.assign(Readable.from([Buffer.from(reply.body ?? "")]), {
            statusCode: reply.status ?? 200,
            headers: reply.headers ?? {},
          }),
        );
      };
      // Like Node, connect straight to an IP address without looking it up.
      if (/^[\d.]+$|^\[/.test(url.hostname)) respond(null);
      else options.lookup(url.hostname, {}, respond);
    },
  });
  return request;
}

vi.mock("node:http", () => ({ request: fakeRequest }));
vi.mock("node:https", () => ({ request: fakeRequest }));

const limits = { image: 100, page: 50 };
const get = (link = "https://shop.example/") => download(link, limits);

beforeEach(() => {
  network.addresses = { "shop.example": ["93.184.216.34"] };
  network.replies = [];
  network.requested = [];
});

describe("private addresses", () => {
  test.each([
    "0.0.0.0",
    "10.0.0.1",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "224.0.0.1",
    "::1",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "2001:db8::1",
    "2002::1",
  ])("refuses a name that resolves to %s", async (address) => {
    network.addresses["shop.example"] = [address];

    await expect(get()).rejects.toThrow("private address");
    expect(network.requested).toEqual([]);
  });

  test("refuses a name when any of its addresses is private", async () => {
    network.addresses["shop.example"] = ["93.184.216.34", "127.0.0.1"];

    await expect(get()).rejects.toThrow("private address");
  });

  test.each(["http://127.0.0.1/", "http://2130706433/", "http://[::1]/"])("refuses %s", async (link) => {
    await expect(get(link)).rejects.toThrow("private address");
    expect(network.requested).toEqual([]);
  });

  test("refuses a redirect to a private address", async () => {
    network.replies = [{ status: 302, headers: { location: "http://192.168.0.1/" } }];

    await expect(get()).rejects.toThrow("private address");
    expect(network.requested).toEqual(["https://shop.example/"]);
  });

  test("allows a public IPv6 address", async () => {
    network.addresses["shop.example"] = ["2606:4700::1111"];

    await expect(get()).resolves.toMatchObject({ url: "https://shop.example/" });
  });
});

describe("links", () => {
  test.each(["shop.example", "ftp://shop.example/", "file:///etc/passwd"])("refuses %s", async (link) => {
    await expect(get(link)).rejects.toThrow("starts with http");
  });

  test.each(["https://user:pass@shop.example/", "https://shop.example:8080/"])("refuses %s", async (link) => {
    await expect(get(link)).rejects.toThrow("isn't supported");
  });
});

describe("responses", () => {
  test("returns the body, type and final address after redirects", async () => {
    network.replies = [
      { status: 301, headers: { location: "/new" } },
      { headers: { "content-type": "TEXT/HTML" }, body: "hello" },
    ];

    await expect(get(" http://shop.example/old ")).resolves.toEqual({
      body: Buffer.from("hello"),
      type: "text/html",
      url: "http://shop.example/new",
    });
  });

  test("gives up after five redirects", async () => {
    network.replies = Array.from({ length: 6 }, () => ({ status: 302, headers: { location: "/again" } }));

    await expect(get()).rejects.toThrow("redirects too many times");
    expect(network.requested).toHaveLength(6);
  });

  test("reports a refusal with its status", async () => {
    network.replies = [{ status: 403 }];

    await expect(get()).rejects.toThrow("(403)");
  });

  test("passes on a failed lookup", async () => {
    await expect(get("https://missing.example/")).rejects.toThrow("ENOTFOUND");
  });

  test.each([
    ["gzip", gzipSync],
    ["br", brotliCompressSync],
    ["deflate", deflateSync],
  ])("decompresses %s", async (encoding, compress) => {
    network.replies = [{ headers: { "content-encoding": encoding }, body: compress("hello") }];

    await expect(get()).resolves.toMatchObject({ body: Buffer.from("hello") });
  });

  test("limits pages and images separately", async () => {
    const body = "a".repeat(80);
    network.replies = [{ headers: { "content-type": "text/html" }, body }];
    await expect(get()).rejects.toThrow(ImportError);

    network.replies = [{ headers: { "content-type": "image/png" }, body }];
    await expect(get()).resolves.toMatchObject({ type: "image/png" });
  });

  test("limits the size after decompression", async () => {
    network.replies = [{ headers: { "content-encoding": "gzip" }, body: gzipSync("a".repeat(1000)) }];

    await expect(get()).rejects.toThrow("too large");
  });
});
