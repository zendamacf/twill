import { expect, test } from "vitest";
import { clientIp } from "./client-ip";

test.each([
  ["203.0.113.5", "203.0.113.5"],
  ["1.2.3.4, 203.0.113.5", "203.0.113.5"],
  ["::ffff:203.0.113.5", "203.0.113.5"],
  ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
  ["2001:0DB8:0001:0002::9", "2001:db8:1:2::/64"],
  ["2001:db8::1", "2001:db8:0:0::/64"],
  ["::1", "0:0:0:0::/64"],
  [null, "unknown"],
  ["", "unknown"],
])("reads %j as %s", (header, address) => {
  expect(clientIp(header)).toBe(address);
});
