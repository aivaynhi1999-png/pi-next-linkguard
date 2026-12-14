'use strict';
/* Chợ Pi (Testnet) backend routes. Mounted by server.js. Zero dependencies.
 * Payment model (U2A, Pi SDK 2.0): buyer pays the app wallet in Test-Pi; server approves only after checking
 *   network === "Pi Testnet" (hard lock), metadata.kind === "cho-pi", listing exists, amount === listing price, memo matches.
 * Seller payout (A2U) is intentionally NOT implemented in this Testnet phase (would need the app wallet seed + legal review).
 */
const fs = require('node:fs');
const path = require('node:path');
const LG = require('../src/core.js');
const M = require('../src/market-core.js');

const PAY_ID_RX = /^[A-Za-z0-9_-]{6,128}$/;
const TXID_RX = /^[A-Za-z0-9]{16,128}$/;
const SLUG_RX = /^[a-z0-9-]{2,64}$/;
const err = (status, msg) => Object.assign(new Error(msg), { status });

function createMarket(ctx) {
  // ctx: { piApi(method, path, opts), verifyUser(token), reportedDomains(), dataFile, seedFile, maxListingsPerDay }
  const dataFile = ctx.dataFile;
  const seed = JSON.parse(fs.readFileSync(ctx.seedFile || path.join(__dirname, '..', 'src', 'market-seed.json'), 'utf8'));
  let DB;
  function fresh() { return { sellers: {}, listings: {}, orders: {}, perUserDay: {}, seq: 0 }; }
  function load() { try { DB = JSON.parse(fs.readFileSync(dataFile, 'utf8')); } catch (e) { DB = fresh(); } }
  function save() { fs.mkdirSync(path.dirname(dataFile), { recursive: true }); const t = dataFile + '.tmp'; fs.writeFileSync(t, JSON.stringify(DB)); fs.renameSync(t, dataFile); }
  load();
  const sellerById = (id) => DB.sellers[id] || seed.sellers.find((s) => s.id === id) || null;
  const listingById = (id) => DB.listings[id] || seed.listings.find((l) => l.id === id) || null;
  const allListings = () => seed.listings.concat(Object.keys(DB.listings).map((k) => DB.listings[k])).filter((l) => l.active !== false);
  const sellerIdForUid = (uid) => 'u-' + require('node:crypto').createHash('sha256').update(String(uid)).digest('hex').slice(0, 16); // never expose raw uid

  function publicSeller(s) {
    const badge = M.sellerBadge(s, LG, { reported: ctx.reportedDomains() });
    return { id: s.id, sample: !!s.sample, displayName: s.displayName, area: s.area, bio: s.bio, contact: s.contact, links: s.links || [],
      completedOrders: s.completedOrders || 0, badge };
  }
  function publicListing(l) {
    const s = sellerById(l.sellerId);
    return { id: l.id, sample: !!l.sample, kind: l.kind, category: l.category, title: l.title, description: l.description, price: l.price, area: l.area,
      sold: l.sold || 0, memo: M.memoFor(l), seller: s ? { id: s.id, displayName: s.displayName, verified: M.sellerBadge(s, LG, { reported: ctx.reportedDomains() }).verified, sample: !!s.sample } : null };
  }
  function today() { return new Date().toISOString().slice(0, 10); }

  async function fetchTestnetPayment(paymentId) {
    if (!PAY_ID_RX.test(String(paymentId || ''))) throw err(400, 'bad paymentId');
    const p = await ctx.piApi('GET', '/v2/payments/' + paymentId);
    if (!M.isTestnetPayment(p)) throw err(409, 'Chợ Pi chỉ chạy Testnet: thanh toán không phải "' + M.ALLOWED_NETWORK + '" bị từ chối');
    return p;
  }

  const exact = {
    'GET /api/market/config': async () => ({ network: M.ALLOWED_NETWORK, categories: M.CATEGORIES, priceMin: M.PRICE_MIN, priceMax: M.PRICE_MAX, sampleNote: seed._note }),
    'GET /api/market/listings': async (b, q) => {
      const cat = q.get('cat') || '', term = (q.get('q') || '').toLowerCase().slice(0, 60), sellerId = q.get('seller') || '';
      const items = allListings().filter((l) => (!cat || l.category === cat) && (!sellerId || l.sellerId === sellerId) &&
        (!term || (l.title + ' ' + l.description + ' ' + l.area).toLowerCase().indexOf(term) !== -1)).map(publicListing);
      items.sort((a, b2) => (b2.seller && b2.seller.verified ? 1 : 0) - (a.seller && a.seller.verified ? 1 : 0) || (a.sample ? 1 : 0) - (b2.sample ? 1 : 0));
      return { network: M.ALLOWED_NETWORK, items };
    },
    'POST /api/market/sellers/me': async (b) => {
      const user = await ctx.verifyUser(b.accessToken);
      const v = M.validateSeller(b);
      if (!v.ok) throw Object.assign(err(422, 'seller profile rejected'), { details: v.errors });
      const id = sellerIdForUid(user.uid), prev = DB.sellers[id] || {};
      DB.sellers[id] = Object.assign({}, v.seller, { id, uid: user.uid, username: user.username, piVerifiedAt: Date.now(), completedOrders: prev.completedOrders || 0, createdAt: prev.createdAt || Date.now() });
      save();
      return publicSeller(DB.sellers[id]);
    },
    'POST /api/market/listings': async (b) => {
      const user = await ctx.verifyUser(b.accessToken);
      const sid = sellerIdForUid(user.uid), seller = DB.sellers[sid];
      if (!seller) throw err(409, 'create your seller profile first');
      const key = user.uid + ':' + today();
      if ((DB.perUserDay[key] || 0) >= (ctx.maxListingsPerDay || 10)) throw err(429, 'daily listing limit reached');
      const v = M.validateListing(b, LG);
      const errors = v.errors.slice();
      if (b.testOnlyAck !== true) errors.push('ack_required');   // sandbox rule: the poster must confirm "tin thử, không giao dịch thật" (strict boolean true)
      if (errors.length) throw Object.assign(err(422, 'listing rejected'), { details: errors });
      DB.perUserDay[key] = (DB.perUserDay[key] || 0) + 1;
      const id = 'l' + (++DB.seq) + '-' + require('node:crypto').randomBytes(3).toString('hex');
      DB.listings[id] = Object.assign({}, v.listing, { id, sellerId: sid, createdAt: Date.now(), sold: 0, active: true });
      save();
      return publicListing(DB.listings[id]);
    },
    'POST /api/market/orders/approve': async (b) => {
      const p = await fetchTestnetPayment(b.paymentId);
      const md = p.metadata || {};
      if (md.kind !== 'cho-pi') throw err(409, 'not a Chợ Pi payment');
      const l = listingById(String(md.listingId || ''));
      if (!l || l.active === false) throw err(409, 'listing not found');
      if (!M.samePrice(p.amount, l.price) || p.memo !== M.memoFor(l)) throw err(409, 'payment does not match listing');
      if (p.direction && p.direction !== 'user_to_app') throw err(409, 'unexpected direction');
      const s = sellerById(l.sellerId);
      if (s && s.uid && p.user_uid && s.uid === p.user_uid) throw err(409, 'sellers cannot buy their own listing');
      await ctx.piApi('POST', '/v2/payments/' + b.paymentId + '/approve');
      DB.orders[b.paymentId] = { listingId: l.id, sellerId: l.sellerId, amount: l.price, status: 'approved', at: Date.now() };
      save();
      return { approved: true, network: M.ALLOWED_NETWORK };
    },
    'POST /api/market/orders/complete': async (b) => {
      if (!TXID_RX.test(String(b.txid || ''))) throw err(400, 'bad txid');
      await fetchTestnetPayment(b.paymentId);
      const o = DB.orders[b.paymentId];
      if (!o || (o.status !== 'approved' && o.status !== 'completed')) throw err(409, 'order was not approved by this server');
      if (o.status !== 'completed') {
        await ctx.piApi('POST', '/v2/payments/' + b.paymentId + '/complete', { body: { txid: b.txid } });
        o.status = 'completed'; o.txid = b.txid; o.completedAt = Date.now();
        const l = DB.listings[o.listingId]; if (l) l.sold = (l.sold || 0) + 1;
        const s = DB.sellers[o.sellerId]; if (s) s.completedOrders = (s.completedOrders || 0) + 1;
        save();
      }
      return { completed: true, network: M.ALLOWED_NETWORK, listingId: o.listingId };
    },
    'POST /api/market/orders/incomplete': async (b) => {
      const p = (b && b.payment) || {};
      const id = String(p.identifier || ''), txid = p.transaction && String(p.transaction.txid || '');
      if (!PAY_ID_RX.test(id)) throw err(400, 'bad payment');
      await fetchTestnetPayment(id);  // re-read from Pi servers; never trust the client copy (network lock applies)
      const o = DB.orders[id];
      if (o && txid && TXID_RX.test(txid) && o.status === 'approved') {
        await ctx.piApi('POST', '/v2/payments/' + id + '/complete', { body: { txid } });
        o.status = 'completed'; o.txid = txid; save();
        return { completed: true };
      }
      return { completed: false };
    },
    'GET /api/market/stats': async () => {
      const orders = Object.keys(DB.orders).map((k) => DB.orders[k]);
      return { sellers: Object.keys(DB.sellers).length, listings: Object.keys(DB.listings).length, ordersApproved: orders.length,
        ordersCompleted: orders.filter((o) => o.status === 'completed').length };
    }
  };

  async function handle(method, pathname, q, getBody) {
    const h = exact[method + ' ' + pathname];
    if (h) return h(method === 'POST' ? await getBody() : {}, q);
    let m;
    if (method === 'GET' && (m = /^\/api\/market\/listings\/([A-Za-z0-9-]{1,64})$/.exec(pathname))) {
      const l = listingById(m[1]); if (!l || l.active === false) throw err(404, 'not found'); return publicListing(l);
    }
    if (method === 'GET' && (m = /^\/api\/market\/sellers\/([A-Za-z0-9-]{1,64})$/.exec(pathname))) {
      if (!SLUG_RX.test(m[1])) throw err(404, 'not found');
      const s = sellerById(m[1]); if (!s) throw err(404, 'not found');
      return Object.assign(publicSeller(s), { listings: allListings().filter((l) => l.sellerId === s.id).map(publicListing) });
    }
    return undefined;
  }
  return { handle, _reset: () => { DB = fresh(); }, _db: () => DB };
}
module.exports = { createMarket };
