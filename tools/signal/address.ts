/**
 * The key a caller's limits are kept under (the signaling rooms' budgets, the feedback quota): an IPv4
 * address as it is, an IPv6 address by its /64 network. One IPv6 subscriber (a home, a phone) is
 * normally given a whole /64 and can use any of its 18 quintillion addresses, so limits kept per full
 * IPv6 address would hold nobody. An IPv4 address written as IPv6 (::ffff:a.b.c.d, as Node reports
 * local callers) counts as that IPv4 address. Anything that does not parse is its own key.
 */
export function addressKey(ip: string): string {
  const s = ip.trim().toLowerCase();
  const mapped = /^(?:::ffff:|0:0:0:0:0:ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (mapped) return mapped[1];
  if (!s.includes(':')) return s;
  const halves = s.split('%')[0].split('::');
  if (halves.length > 2) return s;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  // (An IPv4 tail, as in ::1.2.3.4, fills two groups; it is past the /64 either way.)
  const missing = 8 - left.length - right.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
  const groups = [...left, ...(halves.length === 2 ? Array<string>(Math.max(0, missing)).fill('0') : []), ...right];
  const net = groups.slice(0, 4);
  if (net.length < 4 || net.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return s;
  return `${net.map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}
