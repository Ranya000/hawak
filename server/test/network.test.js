import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientIp, networkOf, parseNetworks } from '../network.js';

const NETS = parseNetworks('192.0.2.0/24, 198.51.100.0/24, 2001:db8::/32');

test('campus or mobile', () => {
  assert.equal(networkOf('192.0.2.40', NETS), 'campus');
  assert.equal(networkOf('::ffff:198.51.100.7', NETS), 'campus');
  assert.equal(networkOf('2001:db8::1', NETS), 'campus');
  assert.equal(networkOf('203.0.113.9', NETS), 'mobile');
  assert.equal(networkOf('', NETS), 'mobile');
  assert.equal(networkOf('192.0.2.40', parseNetworks('')), 'mobile');
});

test('only the hop the proxy saw is trusted', () => {
  const h = { 'x-forwarded-for': '6.6.6.6, 192.0.2.40' };
  assert.equal(clientIp(h, '10.0.0.1', 1), '192.0.2.40');
  assert.equal(clientIp(h, '10.0.0.1', 0), '10.0.0.1');
});
