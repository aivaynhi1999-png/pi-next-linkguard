'use strict';
/* Funnel events (item_view, sell_view, pay_start, share_copy) + server-side order_completed: anonymous daily aggregates only. */
const test = require('node:test'); const assert = require('node:assert');
const { createMarket } = require('../server/market.js');

function memStore() {
  const db = {}; const counts = {};
  const coll = (c) => db[c] || (db[c] = {});
  return {
    counts, async list(c) { return Object.keys(coll(c)).map((id) => ({ id, data: coll(c)[id] })); },
    async get(c, id) { return coll(c)[id] ? JSON.parse(JSON.stringify(coll(c)[id])) : null; },
    async put(c, id, v) { coll(c)[id] = JSON.parse(JSON.stringify(v)); },
    async count(c, f) { const m = coll(c); return Object.keys(m).filter((id) => !f || m[id][f.field] === f.eq).length; },
    async incrQuota() { return 1; },
    async stats(from) { const out = []; Object.keys(counts).forEach((k) => { const [day, metric] = k.split("|"); if (day >= from) out.push({ day, metric, count: counts[k] }); }); return out; },
  };
}
function setup() {
  const store = memStore();
  const day = () => new Date().toISOString().slice(0, 10);
  const count = (m) => { const k = day() + '|' + m; store.counts[k] = (store.counts[k] || 0) + 1; };
  const piApi = async (method, p) => {
    if (method === 'GET') return { identifier: 'pay_test01', network: 'Pi Testnet', amount: 1.5, memo: 'Cho Pi Testnet #s1', metadata: { kind: 'cho-pi', listingId: 's1' }, direction: 'user_to_app', user_uid: 'buyer' };
    return {};
  };
  const mk = createMarket({ piApi, verifyUser: async () => ({ uid: 'u1', username: 'u' }), reportedDomains: () => [], store, count });
  const call = (method, path, body, q) => mk.handle(method, path, q || new URLSearchParams(), async () => body || {});
  return { call, store };
}

test('client funnel events are whitelisted and counted in /stats', async () => {
  const { call } = setup();
  for (const n of ['item_view', 'item_view', 'sell_view', 'pay_start', 'share_copy']) assert.deepStrictEqual(await call('POST', '/api/market/event', { name: n }), { ok: true });
  for (const bad of ['order_completed', 'cho_view', 'listing_new', '', 'x'.repeat(50), '<script>']) {
    await assert.rejects(call('POST', '/api/market/event', { name: bad }), (e) => e.status === 400);
  }
  const s = await call('GET', '/api/market/stats');
  assert.strictEqual(s.totals.item_view, 2); assert.strictEqual(s.totals.sell_view, 1);
  assert.strictEqual(s.totals.pay_start, 1); assert.strictEqual(s.totals.share_copy, 1);
  assert.strictEqual(s.totals.order_completed, 0); assert.strictEqual(s.totals.cho_view, 0);
  assert.ok(!JSON.stringify(s).includes('u1'), 'no user ids in stats');
});

test('order_completed is counted once, server-side, on the first completion only', async () => {
  const { call } = setup();
  const pr = await call('GET', '/api/market/listings/s1').catch(() => null);
  assert.ok(pr, 'sample listing s1 exists');
  await call('POST', '/api/market/orders/approve', { paymentId: 'pay_test01' });
  await call('POST', '/api/market/orders/complete', { paymentId: 'pay_test01', txid: 'abcdef0123456789abcd' });
  await call('POST', '/api/market/orders/complete', { paymentId: 'pay_test01', txid: 'abcdef0123456789abcd' });
  const s = await call('GET', '/api/market/stats');
  assert.strictEqual(s.totals.order_completed, 1);
  assert.strictEqual(s.ordersCompleted, 1);
});
