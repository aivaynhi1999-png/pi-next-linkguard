'use strict';
/* Chợ Pi (Testnet) backend routes. Mounted by server.js. Zero dependencies.
 * Payment model (U2A, Pi SDK 2.0): buyer pays the app wallet in Test-Pi; server approves only after checking
 *   network === "Pi Testnet" (hard lock), metadata.kind === "cho-pi", listing exists, amount === listing price, memo matches.
 * Seller payout (A2U) is intentionally NOT implemented in this Testnet phase (would need the app wallet seed + legal review).
 * Persistence goes through ctx.store (server/store.js): Supabase when configured, local file otherwise.
 */
const fs = require('node:fs');
const path = require('node:path');
const LG = require('../src/core.js');
const M = require('../src/market-core.js');

const PAY_ID_RX = /^[A-Za-z0-9_-]{6,128}$/;
const TXID_RX = /^[A-Za-z0-9]{16,128}$/;
const SLUG_RX = /^[a-z0-9-]{2,64}$/;
const err = (status, msg) => Object.assign(new Error(msg), { status });
const METRICS = ['cho_view', 'listing_new', 'item_view', 'sell_view', 'pay_start', 'order_completed', 'share_copy'];
const CLIENT_EVENTS = ['item_view', 'sell_view', 'pay_start', 'share_copy'];   // anonymous funnel events the browser may report (whitelist; nothing personal stored)

function createMarket(ctx) {
  // ctx: { piApi(method, path, opts), verifyUser(token), reportedDomains(), store, count(metric), seedFile, maxListingsPerDay }
  const store = ctx.store;
  const countStat = ctx.count || (() => {});
  const seed = JSON.parse(fs.readFileSync(ctx.seedFile || path.join(__dirname, '..', 'src', 'market-seed.json'), 'utf8'));
  const crypto = require('node:crypto');
  const sellerIdForUid = (uid) => 'u-' + crypto.createHash('sha256').update(String(uid)).digest('hex').slice(0, 16); // never expose raw uid

  /* One read of the stored sellers/listings per request (small catalogue; the adapter caps a page at 1000 rows). */
  async function dataset() {
    const [ss, ls] = await Promise.all([store.list('sellers'), store.list('listings')]);
    const sellers = {}; ss.forEach((r) => { sellers[r.id] = r.data; });
    return { sellers, listings: ls.map((r) => r.data),
      seller: (id) => sellers[id] || seed.sellers.find((s) => s.id === id) || null };
  }
  async function getSeller(id) { return (await store.get('sellers', id)) || seed.sellers.find((s) => s.id === id) || null; }
  async function getListing(id) { return (await store.get('listings', id)) || seed.listings.find((l) => l.id === id) || null; }

  function publicSeller(s) {
    const badge = M.sellerBadge(s, LG, { reported: ctx.reportedDomains() });
    return { id: s.id, sample: !!s.sample, displayName: s.displayName, area: s.area, bio: s.bio, contact: s.contact, links: s.links || [],
      completedOrders: s.completedOrders || 0, badge };
  }
  function publicListing(l, sellerOf) {
    const s = sellerOf(l.sellerId);
    return { id: l.id, sample: !!l.sample, kind: l.kind, category: l.category, title: l.title, description: l.description, price: l.price, area: l.area,
      sold: l.sold || 0, memo: M.memoFor(l), seller: s ? { id: s.id, displayName: s.displayName, verified: M.sellerBadge(s, LG, { reported: ctx.reportedDomains() }).verified, sample: !!s.sample } : null };
  }
  const today = () => new Date().toISOString().slice(0, 10);
  const oneSeller = (s) => (id) => (s && s.id === id ? s : null);

  async function fetchTestnetPayment(paymentId) {
    if (!PAY_ID_RX.test(String(paymentId || ''))) throw err(400, 'bad paymentId');
    const p = await ctx.piApi('GET', '/v2/payments/' + paymentId);
    if (!M.isTestnetPayment(p)) throw err(409, 'Chợ Pi chỉ chạy Testnet: thanh toán không phải "' + M.ALLOWED_NETWORK + '" bị từ chối');
    return p;
  }

  /* Aggregate-only KPI: daily anonymous counters, zero-filled for every day of the window (UTC days). */
  async function dailyStats(days) {
    const n = Math.min(Math.max(parseInt(days, 10) || 7, 1), 90);
    const list = [];
    for (let i = n - 1; i >= 0; i--) list.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
    const rows = await store.stats(list[0]);
    const daily = list.map((day) => { const o = { day }; METRICS.forEach((m) => { o[m] = 0; }); return o; });
    rows.forEach((r) => { const d = daily.find((x) => x.day === r.day); if (d && METRICS.indexOf(r.metric) !== -1) d[r.metric] = r.count; });
    const totals = {}; METRICS.forEach((m) => { totals[m] = daily.reduce((a, d) => a + d[m], 0); });
    return { days: n, timezone: 'UTC', daily, totals };
  }

  const exact = {
    'GET /api/market/config': async () => ({ network: M.ALLOWED_NETWORK, categories: M.CATEGORIES, priceMin: M.PRICE_MIN, priceMax: M.PRICE_MAX, sampleNote: seed._note }),
    'GET /api/market/listings': async (b, q) => {
      const cat = q.get('cat') || '', term = (q.get('q') || '').toLowerCase().slice(0, 60), sellerId = q.get('seller') || '';
      const ds = await dataset();
      const all = seed.listings.concat(ds.listings).filter((l) => l.active !== false);
      const items = all.filter((l) => (!cat || l.category === cat) && (!sellerId || l.sellerId === sellerId) &&
        (!term || (l.title + ' ' + l.description + ' ' + l.area).toLowerCase().indexOf(term) !== -1)).map((l) => publicListing(l, ds.seller));
      items.sort((a, b2) => (b2.seller && b2.seller.verified ? 1 : 0) - (a.seller && a.seller.verified ? 1 : 0) || (a.sample ? 1 : 0) - (b2.sample ? 1 : 0));
      return { network: M.ALLOWED_NETWORK, items };
    },
    'POST /api/market/sellers/me': async (b) => {
      const user = await ctx.verifyUser(b.accessToken);
      const v = M.validateSeller(b);
      if (!v.ok) throw Object.assign(err(422, 'seller profile rejected'), { details: v.errors });
      const id = sellerIdForUid(user.uid), prev = (await store.get('sellers', id)) || {};
      const rec = Object.assign({}, v.seller, { id, uid: user.uid, username: user.username, piVerifiedAt: Date.now(), completedOrders: prev.completedOrders || 0, createdAt: prev.createdAt || Date.now() });
      await store.put('sellers', id, rec);
      return publicSeller(rec);
    },
    'POST /api/market/listings': async (b) => {
      const user = await ctx.verifyUser(b.accessToken);
      const sid = sellerIdForUid(user.uid), seller = await store.get('sellers', sid);
      if (!seller) throw err(409, 'create your seller profile first');
      const v = M.validateListing(b, LG);
      const errors = v.errors.slice();
      if (b.testOnlyAck !== true) errors.push('ack_required');   // sandbox rule: the poster must confirm "tin thử, không giao dịch thật" (strict boolean true)
      if (errors.length) throw Object.assign(err(422, 'listing rejected'), { details: errors });
      if ((await store.incrQuota('listing:' + sid + ':' + today())) > (ctx.maxListingsPerDay || 10)) throw err(429, 'daily listing limit reached');
      const id = 'l' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
      const rec = Object.assign({}, v.listing, { id, sellerId: sid, createdAt: Date.now(), sold: 0, active: true });
      await store.put('listings', id, rec);
      countStat('listing_new');
      return publicListing(rec, oneSeller(seller));
    },
    'POST /api/market/orders/approve': async (b) => {
      const p = await fetchTestnetPayment(b.paymentId);
      const md = p.metadata || {};
      if (md.kind !== 'cho-pi') throw err(409, 'not a Chợ Pi payment');
      const l = await getListing(String(md.listingId || ''));
      if (!l || l.active === false) throw err(409, 'listing not found');
      if (!M.samePrice(p.amount, l.price) || p.memo !== M.memoFor(l)) throw err(409, 'payment does not match listing');
      if (p.direction && p.direction !== 'user_to_app') throw err(409, 'unexpected direction');
      const s = await getSeller(l.sellerId);
      if (s && s.uid && p.user_uid && s.uid === p.user_uid) throw err(409, 'sellers cannot buy their own listing');
      await ctx.piApi('POST', '/v2/payments/' + b.paymentId + '/approve');
      await store.put('orders', b.paymentId, { listingId: l.id, sellerId: l.sellerId, amount: l.price, status: 'approved', at: Date.now() });
      return { approved: true, network: M.ALLOWED_NETWORK };
    },
    'POST /api/market/orders/complete': async (b) => {
      if (!TXID_RX.test(String(b.txid || ''))) throw err(400, 'bad txid');
      await fetchTestnetPayment(b.paymentId);
      const o = await store.get('orders', b.paymentId);
      if (!o || (o.status !== 'approved' && o.status !== 'completed')) throw err(409, 'order was not approved by this server');
      if (o.status !== 'completed') {
        await ctx.piApi('POST', '/v2/payments/' + b.paymentId + '/complete', { body: { txid: b.txid } });
        o.status = 'completed'; o.txid = b.txid; o.completedAt = Date.now();
        await store.put('orders', b.paymentId, o);
        const l = await store.get('listings', o.listingId); if (l) { l.sold = (l.sold || 0) + 1; await store.put('listings', o.listingId, l); }
        const s = await store.get('sellers', o.sellerId); if (s) { s.completedOrders = (s.completedOrders || 0) + 1; await store.put('sellers', o.sellerId, s); }
        countStat('order_completed');
      }
      return { completed: true, network: M.ALLOWED_NETWORK, listingId: o.listingId };
    },
    'POST /api/market/orders/incomplete': async (b) => {
      const p = (b && b.payment) || {};
      const id = String(p.identifier || ''), txid = p.transaction && String(p.transaction.txid || '');
      if (!PAY_ID_RX.test(id)) throw err(400, 'bad payment');
      await fetchTestnetPayment(id);  // re-read from Pi servers; never trust the client copy (network lock applies)
      const o = await store.get('orders', id);
      if (o && txid && TXID_RX.test(txid) && o.status === 'approved') {
        await ctx.piApi('POST', '/v2/payments/' + id + '/complete', { body: { txid } });
        o.status = 'completed'; o.txid = txid; await store.put('orders', id, o);
        return { completed: true };
      }
      return { completed: false };
    },
    'POST /api/market/event': async (b) => {
      const name = String((b && b.name) || '');
      if (CLIENT_EVENTS.indexOf(name) === -1) throw err(400, 'unknown event');
      countStat(name);   // daily aggregate only: no cookie, no IP, no user id
      return { ok: true };
    },
    'GET /api/market/stats': async (b, q) => {
      const [sellers, listings, ordersApproved, ordersCompleted, kpi] = await Promise.all([store.count('sellers'), store.count('listings'), store.count('orders'),
        store.count('orders', { field: 'status', eq: 'completed' }), dailyStats(q && q.get('days'))]);
      return Object.assign({ sellers, listings, ordersApproved, ordersCompleted }, kpi);   // aggregate numbers only
    }
  };

  async function handle(method, pathname, q, getBody) {
    const h = exact[method + ' ' + pathname];
    if (h) return h(method === 'POST' ? await getBody() : {}, q || new URLSearchParams());
    let m;
    if (method === 'GET' && (m = /^\/api\/market\/listings\/([A-Za-z0-9-]{1,64})$/.exec(pathname))) {
      const l = await getListing(m[1]); if (!l || l.active === false) throw err(404, 'not found');
      return publicListing(l, oneSeller(await getSeller(l.sellerId)));
    }
    if (method === 'GET' && (m = /^\/api\/market\/sellers\/([A-Za-z0-9-]{1,64})$/.exec(pathname))) {
      if (!SLUG_RX.test(m[1])) throw err(404, 'not found');
      const ds = await dataset(); const s = ds.seller(m[1]); if (!s) throw err(404, 'not found');
      const mine = seed.listings.concat(ds.listings).filter((l) => l.active !== false && l.sellerId === s.id);
      return Object.assign(publicSeller(s), { listings: mine.map((l) => publicListing(l, ds.seller)) });
    }
    return undefined;
  }
  return { handle };
}
module.exports = { createMarket };
