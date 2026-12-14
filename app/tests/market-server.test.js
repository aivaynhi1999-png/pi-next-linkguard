'use strict';
const test = require('node:test'); const assert = require('node:assert');
const http = require('node:http'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');

/* Mock Pi Platform API with the PaymentDTO "network" field. Records every call (incl. auth header) to prove routing + key use. */
const calls = [];
const pay = (id, o) => Object.assign({ identifier: id, network: 'Pi Testnet', amount: 1.5, memo: 'Cho Pi Testnet #s1', metadata: { kind: 'cho-pi', listingId: 's1' },
  user_uid: 'uid-buyer', direction: 'user_to_app', status: {} }, o);
const PAYMENTS = {
  pay_t_ok_0001: pay('pay_t_ok_0001'),
  pay_main_0001: pay('pay_main_0001', { network: 'Pi Network' }),
  pay_t_tamper1: pay('pay_t_tamper1', { amount: 0.01 }),
  pay_t_memo001: pay('pay_t_memo001', { memo: 'Support LinkGuard safety checks' }),
  pay_t_kind001: pay('pay_t_kind001', { metadata: { kind: 'support', listingId: 's1' } }),
  pay_t_noorder: pay('pay_t_noorder'),
  pay_t_inc0001: pay('pay_t_inc0001'),
  pay_t_nolist1: pay('pay_t_nolist1', { metadata: { kind: 'cho-pi', listingId: 'nope' } })
};
const USERS = { tok_alice_000001: { uid: 'uid-alice', username: 'alice' }, tok_bob_00000002: { uid: 'uid-bob', username: 'bob' },
  tok_carol_000003: { uid: 'uid-carol', username: 'carol' }, tok_dave_0000004: { uid: 'uid-dave', username: 'dave' } };
const mock = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    calls.push({ m: req.method, u: req.url, auth: req.headers.authorization, body });
    const j = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url === '/v2/me') { const u = USERS[(req.headers.authorization || '').replace('Bearer ', '')]; return u ? j(200, u) : j(401, { error: 'unauthorized' }); }
    if (!['Key lg-test-key', 'Key cho-test-key'].includes(req.headers.authorization)) return j(401, { error: 'bad key' });
    let m = /^\/v2\/payments\/([^/]+)$/.exec(req.url); if (m && req.method === 'GET') return PAYMENTS[m[1]] ? j(200, PAYMENTS[m[1]]) : j(404, {});
    m = /^\/v2\/payments\/([^/]+)\/(approve|complete)$/.exec(req.url); if (m && req.method === 'POST') return j(200, { identifier: m[1], status: m[2] });
    j(404, {});
  });
});
let srv, base, tmp, S;
test.before(async () => {
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cho-srv-'));
  Object.assign(process.env, { PI_API_BASE: 'http://127.0.0.1:' + mock.address().port, PI_API_KEY: 'lg-test-key', CHO_PI_API_KEY: 'cho-test-key',
    REPORTS_FILE: path.join(tmp, 'reports.json'), MARKET_FILE: path.join(tmp, 'market.json'), MIN_REPORTERS: '2' });
  delete require.cache[require.resolve('../server/server.js')];
  S = require('../server/server.js'); S._reset();
  // self-contained: build the static site into a temp dir (works from a clean checkout/backup without public/)
  const out = path.join(tmp, 'public');
  require('node:child_process').execFileSync('node', [path.join(__dirname, '..', 'scripts', 'build.js')], { env: Object.assign({}, process.env, { OUT_DIR: out }), stdio: 'pipe' });
  S.CFG.publicDir = out;
  srv = S.createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
});
test.after(() => { srv.close(); mock.close(); delete process.env.CHO_PI_API_KEY; delete process.env.MARKET_FILE; });
const bodies = [];
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => { const t = await r.text(); bodies.push(t + JSON.stringify([...r.headers])); return { s: r.status, j: JSON.parse(t) }; });
const get = (p) => fetch(base + p).then(async (r) => { const t = await r.text(); bodies.push(t); return { s: r.status, t, h: r.headers, j: (() => { try { return JSON.parse(t); } catch (e) { return null; } })() }; });
const since = (n) => calls.slice(n);

test('/cho and /cho/ serve the market page with CSP; config reports Testnet', async () => {
  for (const p of ['/cho', '/cho/']) { const r = await get(p); assert.strictEqual(r.s, 200, p); assert.match(r.t, /Chợ Pi/); assert.match(r.h.get('content-security-policy'), /script-src 'self' https:\/\/sdk\.minepi\.com/); }
  const c = await get('/api/market/config'); assert.strictEqual(c.j.network, 'Pi Testnet'); assert.strictEqual(c.j.categories.length, 6);
});
test('catalog lists sample data, filters by category and search, 404 on unknown ids', async () => {
  let r = await get('/api/market/listings'); assert.strictEqual(r.s, 200); assert.ok(r.j.items.length >= 8); assert.ok(r.j.items.every((i) => i.sample));
  r = await get('/api/market/listings?cat=design'); assert.ok(r.j.items.length >= 2 && r.j.items.every((i) => i.category === 'design'));
  r = await get('/api/market/listings?q=' + encodeURIComponent('Tin thử #3')); assert.ok(r.j.items.some((i) => i.id === 's3'));
  assert.strictEqual((await get('/api/market/listings/s1')).j.memo, 'Cho Pi Testnet #s1');
  assert.strictEqual((await get('/api/market/listings/zzz')).s, 404);
  assert.strictEqual((await get('/api/market/sellers/nope-nope')).s, 404);
  const warn = await get('/api/market/sellers/mau-canh-bao'); assert.strictEqual(warn.j.badge.verified, false);
  assert.strictEqual(warn.j.badge.checks.find((c) => c.id === 'links_clean').pass, false); assert.ok(warn.j.listings.length >= 1);
  assert.ok(!('uid' in warn.j), 'uid never exposed');
});
test('seller profile: Pi auth required (server-side /v2/me), compliance + LinkGuard checks, verified badge', async () => {
  assert.strictEqual((await post('/api/market/sellers/me', { accessToken: 'tok_unknown_xyz', displayName: 'X shop' })).s, 401);
  const bad = await post('/api/market/sellers/me', { accessToken: 'tok_alice_000001', displayName: 'Alice', contact: 'Thu mua π giá cao, 20 USDT' });
  assert.strictEqual(bad.s, 422); assert.ok(bad.j.details.includes('forbidden:peer_trading') && bad.j.details.includes('forbidden:fiat_foreign'));
  const ok = await post('/api/market/sellers/me', { accessToken: 'tok_alice_000001', displayName: 'Alice Handmade', area: 'Huế', bio: 'Đồ đan len', contact: 'Nhắn trong app', links: ['https://www.facebook.com/alice.handmade'] });
  assert.strictEqual(ok.s, 200); assert.strictEqual(ok.j.badge.verified, true); assert.match(ok.j.id, /^u-[0-9a-f]{16}$/); assert.ok(!JSON.stringify(ok.j).includes('uid-alice'));
  const sus = await post('/api/market/sellers/me', { accessToken: 'tok_bob_00000002', displayName: 'Bob Shop', contact: 'Xác minh đơn tại m1nepi-verify.top', links: ['https://bit.ly/bobshop'] });
  assert.strictEqual(sus.s, 200); assert.strictEqual(sus.j.badge.verified, false);
});
let aliceListing;
test('listings: need a seller profile, validation + forbidden strings rejected, success is public', async () => {
  assert.strictEqual((await post('/api/market/listings', { testOnlyAck: true, accessToken: 'tok_carol_000003', title: 'Khăn len', description: 'Khăn len đan tay', category: 'fashion', price: 1 })).s, 409);
  const v = await post('/api/market/listings', { testOnlyAck: true, accessToken: 'tok_alice_000001', title: 'Khăn len 50k', description: 'Xem tại https://okx.com/join/abc', category: 'fashion', price: 1 });
  assert.strictEqual(v.s, 422); assert.ok(v.j.details.includes('forbidden:fiat_local')); assert.ok(v.j.details.includes('forbidden:exchange_promo')); assert.ok(v.j.details.includes('no_links_in_listing'));
  const ok = await post('/api/market/listings', { testOnlyAck: true, accessToken: 'tok_alice_000001', title: 'Khăn len đan tay <b>xinh</b>', description: 'Len cotton mềm, dài 1m6', category: 'fashion', kind: 'goods', price: 1.25, area: 'Huế' });
  assert.strictEqual(ok.s, 200); aliceListing = ok.j; assert.strictEqual(ok.j.seller.verified, true); assert.strictEqual(ok.j.memo, 'Cho Pi Testnet #' + ok.j.id);
  const list = await get('/api/market/listings?cat=fashion'); assert.strictEqual(list.j.items[0].id, ok.j.id, 'verified real sellers sorted first');
});
test('listings: per-user daily limit (10)', async () => {
  let last; for (let i = 0; i < 11; i++) last = await post('/api/market/listings', { testOnlyAck: true, accessToken: 'tok_alice_000001', title: 'Mẫu số ' + i, description: 'Mô tả đủ dài số ' + i, category: 'home', price: 1 });
  assert.strictEqual(last.s, 429);
});
test('approve: Testnet payment matching listing is approved with the Chợ Pi key', async () => {
  const n = calls.length; const r = await post('/api/market/orders/approve', { paymentId: 'pay_t_ok_0001' });
  assert.strictEqual(r.s, 200); assert.deepStrictEqual(r.j, { approved: true, network: 'Pi Testnet' });
  assert.ok(since(n).some((c) => c.m === 'POST' && c.u === '/v2/payments/pay_t_ok_0001/approve' && c.auth === 'Key cho-test-key'));
});
test('MAINNET LOCK: "Pi Network" payment is refused before any approve/complete call', async () => {
  const n = calls.length;
  const r = await post('/api/market/orders/approve', { paymentId: 'pay_main_0001' }); assert.strictEqual(r.s, 409); assert.match(r.j.error, /Testnet/);
  assert.strictEqual((await post('/api/market/orders/complete', { paymentId: 'pay_main_0001', txid: 'abcdef0123456789abcdef' })).s, 409);
  assert.strictEqual((await post('/api/market/orders/incomplete', { payment: { identifier: 'pay_main_0001', network: 'Pi Testnet', transaction: { txid: 'abcdef0123456789abcdef' } } })).s, 409, 'client copy of network is not trusted');
  assert.strictEqual((await post('/api/payments/incomplete', { payment: { identifier: 'pay_main_0001', metadata: { kind: 'cho-pi' }, transaction: { txid: 'abcdef0123456789abcdef' } } })).s, 409, 'LinkGuard route delegates cho-pi payments to the lock');
  assert.ok(!since(n).some((c) => /\/(approve|complete)$/.test(c.u)));
});
test('approve refuses tampered amount, wrong memo, foreign metadata, unknown listing, self-purchase, bad id', async () => {
  const n = calls.length;
  for (const id of ['pay_t_tamper1', 'pay_t_memo001', 'pay_t_kind001', 'pay_t_nolist1']) assert.strictEqual((await post('/api/market/orders/approve', { paymentId: id })).s, 409, id);
  assert.strictEqual((await post('/api/market/orders/approve', { paymentId: '../me' })).s, 400);
  assert.ok(!since(n).some((c) => c.u.endsWith('/approve')));
});
test('complete: only for orders this server approved; forwards txid once; counts sale', async () => {
  assert.strictEqual((await post('/api/market/orders/complete', { paymentId: 'pay_t_noorder', txid: 'abcdef0123456789abcdef' })).s, 409);
  assert.strictEqual((await post('/api/market/orders/complete', { paymentId: 'pay_t_ok_0001', txid: 'bad txid!' })).s, 400);
  const n = calls.length;
  const r = await post('/api/market/orders/complete', { paymentId: 'pay_t_ok_0001', txid: 'abcdef0123456789abcdef' }); assert.strictEqual(r.s, 200); assert.strictEqual(r.j.listingId, 's1');
  const c = since(n).find((x) => x.u === '/v2/payments/pay_t_ok_0001/complete'); assert.deepStrictEqual(JSON.parse(c.body), { txid: 'abcdef0123456789abcdef' }); assert.strictEqual(c.auth, 'Key cho-test-key');
  const n2 = calls.length; assert.strictEqual((await post('/api/market/orders/complete', { paymentId: 'pay_t_ok_0001', txid: 'abcdef0123456789abcdef' })).s, 200);
  assert.ok(!since(n2).some((x) => x.u.endsWith('/complete')), 'idempotent');
  const st = await get('/api/market/stats'); assert.strictEqual(st.j.ordersCompleted, 1);
});
test('incomplete Testnet payment approved earlier is completed; unknown one is left alone', async () => {
  assert.strictEqual((await post('/api/market/orders/approve', { paymentId: 'pay_t_inc0001' })).s, 200);
  assert.deepStrictEqual((await post('/api/market/orders/incomplete', { payment: { identifier: 'pay_t_inc0001', transaction: { txid: 'fedcba9876543210fedcba' } } })).j, { completed: true });
  assert.deepStrictEqual((await post('/api/market/orders/incomplete', { payment: { identifier: 'pay_t_noorder', transaction: { txid: 'fedcba9876543210fedcba' } } })).j, { completed: false });
});
test('self-purchase refused (seller uid === payer uid)', async () => {
  PAYMENTS.pay_t_self001 = pay('pay_t_self001', { amount: aliceListing.price, memo: aliceListing.memo, metadata: { kind: 'cho-pi', listingId: aliceListing.id }, user_uid: 'uid-alice' });
  assert.strictEqual((await post('/api/market/orders/approve', { paymentId: 'pay_t_self001' })).s, 409);
});
test('community reports revoke the verified badge (LinkGuard layer shared)', async () => {
  await post('/api/market/sellers/me', { accessToken: 'tok_dave_0000004', displayName: 'Dave Repair', contact: 'Nhắn trong app', links: ['https://dave-fix.example.net'] });
  let s = (await get('/api/market/listings')).j; // warm
  await post('/api/report', { accessToken: 'tok_alice_000001', link: 'https://dave-fix.example.net/a' });
  const sid = (await post('/api/market/sellers/me', { accessToken: 'tok_dave_0000004', displayName: 'Dave Repair', contact: 'Nhắn trong app', links: ['https://dave-fix.example.net'] })).j;
  assert.strictEqual(sid.badge.verified, true, 'one report is below threshold');
  await post('/api/report', { accessToken: 'tok_bob_00000002', link: 'dave-fix.example.net' });
  const after = await get('/api/market/sellers/' + sid.id); assert.strictEqual(after.j.badge.verified, false);
  assert.deepStrictEqual(after.j.badge.checks.find((c) => c.id === 'not_reported').detail, ['example.net']);
});
test('market data persisted to MARKET_FILE; secrets never leak into any response', async () => {
  assert.ok(fs.existsSync(process.env.MARKET_FILE));
  const all = bodies.join('\n'); assert.ok(!all.includes('cho-test-key') && !all.includes('lg-test-key'));
  assert.ok(!fs.readFileSync(process.env.MARKET_FILE, 'utf8').includes('test-key'));
});
test('LinkGuard support payment still uses PI_API_KEY (no regression)', async () => {
  S.CFG.supportAmount = 0.1;
  PAYMENTS.pay_support_1 = { identifier: 'pay_support_1', amount: 0.1, memo: 'Support LinkGuard safety checks' };
  const n = calls.length; assert.strictEqual((await post('/api/payments/approve', { paymentId: 'pay_support_1' })).s, 200);
  assert.ok(since(n).some((c) => c.u === '/v2/payments/pay_support_1/approve' && c.auth === 'Key lg-test-key'));
});
