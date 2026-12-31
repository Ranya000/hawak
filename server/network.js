// Whether a request came through the university network (its phone is already counted by Wi-Fi) or not.
// Same rule as backend/hawak_ai/presence.py. Only the network is checked, never the device.
// The university's ranges are configuration (HAWAK_CAMPUS_NETWORKS); none are stored in the repository.
import net from 'node:net';

export function parseNetworks(value = '') {
  return value.split(',').map((s) => s.trim()).filter(Boolean).map((cidr) => {
    const [ip, bits] = cidr.split('/');
    const type = net.isIPv6(ip) ? 'ipv6' : 'ipv4';
    const list = new net.BlockList();
    list.addSubnet(ip, Number(bits ?? (type === 'ipv6' ? 128 : 32)), type);
    return { list, type };
  });
}

export function networkOf(ip, networks) {
  if (!ip) return 'mobile';
  const addr = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  const type = net.isIPv6(addr) ? 'ipv6' : net.isIPv4(addr) ? 'ipv4' : null;
  if (!type) return 'mobile';
  return networks.some((n) => n.type === type && n.list.check(addr, type)) ? 'campus' : 'mobile';
}

// The phone's address. Behind a proxy (Render adds one) the last X-Forwarded-For entry is the one the
// proxy saw; earlier entries can be forged by the client.
export function clientIp(headers, peer, trustedProxies = 0) {
  const hops = String(headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (trustedProxies > 0 && hops.length >= trustedProxies) return hops[hops.length - trustedProxies];
  return peer;
}
