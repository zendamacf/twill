import { afterEach, describe, expect, it, vi } from "vitest";
import { umamiConfig } from "./umami";

const configure = (websiteId: string, hostUrl: string) => {
  vi.stubEnv("UMAMI_WEBSITE_ID", websiteId);
  vi.stubEnv("UMAMI_HOST_URL", hostUrl);
};

describe("umamiConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the website and where Umami is", () => {
    configure("abc", "https://stats.example.com/");
    expect(umamiConfig()).toEqual({
      websiteId: "abc",
      hostUrl: "https://stats.example.com",
      origin: "https://stats.example.com",
    });
  });

  it("keeps a path that Umami is served under", () => {
    configure("abc", "https://example.com/umami/");
    expect(umamiConfig()).toMatchObject({ hostUrl: "https://example.com/umami", origin: "https://example.com" });
  });

  it.each([
    ["", "https://stats.example.com"],
    ["abc", ""],
    ["abc", "stats.example.com"],
    ["abc", "ftp://stats.example.com"],
  ])("is off for website %j at %j", (websiteId, hostUrl) => {
    configure(websiteId, hostUrl);
    expect(umamiConfig()).toBeNull();
  });
});
