import { isIPv4, isIPv6 } from "node:net";

/**
 * The network a per-address limit counts. An IPv4 address counts as itself. An IPv6 address counts
 * as its /64, because one home, phone or server gets a whole /64 and could take a fresh address for
 * every request. An IPv4 address written as IPv6 (`::ffff:203.0.113.7`) counts as the IPv4 address.
 * Better Auth's own limits group addresses the same way (its `ipv6Subnet` defaults to 64).
 */
export function limitNetwork(ip: string): string {
  const address = ip.split("%", 1)[0]!;
  if (!isIPv6(address)) return address;
  const groups = groupsOf(address);
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    const [high, low] = [groups[6]!, groups[7]!];
    const mapped = [Math.floor(high / 256), high % 256, Math.floor(low / 256), low % 256].join(".");
    if (isIPv4(mapped)) return mapped;
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(":")}::/64`;
}

/** The eight 16-bit groups of a valid IPv6 address, with `::` and an IPv4 tail expanded. */
function groupsOf(address: string): number[] {
  const gap = address.indexOf("::");
  const parts = (text: string) => (text ? text.split(":") : []);
  const numbers = (list: string[]) =>
    list.flatMap((part) => {
      if (!part.includes(".")) return [Number.parseInt(part, 16)];
      const [a, b, c, d] = part.split(".").map(Number);
      return [a! * 256 + b!, c! * 256 + d!];
    });
  const head = numbers(parts(gap < 0 ? address : address.slice(0, gap)));
  const tail = numbers(parts(gap < 0 ? "" : address.slice(gap + 2)));
  return [...head, ...Array<number>(8 - head.length - tail.length).fill(0), ...tail];
}
