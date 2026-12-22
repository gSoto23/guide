import { describe, expect, it } from "vitest";
import { limitNetwork } from "../../src/common/limit-network.js";

describe("the network a per-address limit counts", () => {
  it("counts an IPv4 address as itself, also when written as IPv6", () => {
    expect(limitNetwork("203.0.113.7")).toBe("203.0.113.7");
    expect(limitNetwork("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(limitNetwork("::FFFF:cb00:7107")).toBe("203.0.113.7");
  });

  it("counts every IPv6 address of one /64 as that /64, however it is written", () => {
    const network = "2001:db8:1:2::/64";
    expect(limitNetwork("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(network);
    expect(limitNetwork("2001:0DB8:0001:0002::1")).toBe(network);
    expect(limitNetwork("2001:db8:1:2::")).toBe(network);
    expect(limitNetwork("2001:db8:1:2:0:0:0:ffff")).toBe(network);
    expect(limitNetwork("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
  });

  it("expands short forms, drops a zone and keeps an IPv4 tail out of the prefix", () => {
    expect(limitNetwork("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(limitNetwork("fe80::1%en0")).toBe("fe80:0:0:0::/64");
    expect(limitNetwork("::1")).toBe("0:0:0:0::/64");
    expect(limitNetwork("64:ff9b::203.0.113.7")).toBe("64:ff9b:0:0::/64");
  });

  it("leaves anything that isn't an address as it is", () => {
    expect(limitNetwork("")).toBe("");
    expect(limitNetwork("unknown")).toBe("unknown");
  });
});
