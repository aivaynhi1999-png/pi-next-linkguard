'use strict';
const test = require('node:test'); const assert = require('node:assert');
const http = require('node:http'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');

/* Mock Pi Platform API: /v2/me (Bearer), /v2/payments/:id (Key), approve, complete. Records calls. */
const calls = [];
const PAYMENTS = { pay_good_123: { identifier: 'pay_good_123', amount: 0.1, memo: 'Support LinkGuard safety checks' },
  pay_evil_123: { identifier: 'pay_evil_123', amount: 50, memo: 'Support LinkGuard safety checks' } };
const USERS = { tok_alice_000001: { uid: 'uid-alice', username: 'alice' }, tok_bob_00000002: { uid: 'uid-bob', username: 'bob' }, tok_carol_000003: { uid: 'uid-carol', username: 'carol' } };
const mock = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    calls.push({ m: req.method, u: req.url, auth: req.headers.authorization, body });
    const j = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url === '/v2/me') { const u = USERS[(req.headers.authorization || '').replace('Bearer ', '')]; return u ? j(200, u) : j(401, { error: 'unauthorized' }); }
    if (req.headers.authorization !== 'Key test-key') return j(401, { error: 'bad key' });
    let m = /^\/v2\/payments\/([^/]+)$/.exec(req.url); if (m && req.method === 'GET') return PAYMENTS[m[1]] ? j(200, PAYMENTS[m[1]]) : j(404, {});
    m = /^\/v2\/payments\/([^/]+)\/(approve|complete)$/.exec(req.url); if (m && req.method === 'POST') return j(200, { identifier: m[1], status: m[2] });
    j(404, {});
  });
});

let srv, base, tmp;
test.before(async () => {
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-srv-'));
  process.env.PI_API_BASE = 'http://127.0.0.1:' + mock.address().port; process.env.PI_API_KEY = 'test-key';
  process.env.REPORTS_FILE = path.join(tmp, 'reports.json'); process.env.MIN_REPORTERS = '2';
  delete require.cache[require.resolve('../server/server.js')];
  const S = require('../server/server.js');
  srv = S.createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
});
test.after(() => { srv.close(); mock.close(); });
const post = (p, b, raw) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw != null ? raw : JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json(), h: r.headers }));
const get = (p) => fetch(base + p).then(async (r) => ({ s: r.status, t: await r.text(), h: r.headers }));

test('health reports configured', async () => { const r = await get('/api/health'); assert.strictEqual(r.s, 200); assert.deepStrictEqual(JSON.parse(r.t), { ok: true, configured: true }); });
test('security headers on API and static', async () => {
  const r = await get('/api/health'); assert.match(r.h.get('content-security-policy'), /script-src 'self' https:\/\/sdk\.minepi\.com/); assert.strictEqual(r.h.get('x-content-type-options'), 'nosniff');
});
test('/privacy and /privacy-policy return 200 bilingual HTML', async () => {
  for (const p of ['/privacy', '/privacy/', '/privacy-policy']) {
    const r = await get(p); assert.strictEqual(r.s, 200, p); assert.match(r.h.get('content-type'), /text\/html/);
    assert.match(r.t, /Privacy Policy/); assert.match(r.t, /Chính sách quyền riêng tư/); assert.match(r.t, /lang="vi"/);
  }
});
test('/terms and /terms-of-service return 200 bilingual HTML', async () => {
  for (const p of ['/terms', '/terms/', '/terms-of-service']) {
    const r = await get(p); assert.strictEqual(r.s, 200, p); assert.match(r.h.get('content-type'), /text\/html/);
    assert.match(r.t, /Terms of Service/); assert.match(r.t, /Điều khoản sử dụng/); assert.match(r.t, /lang="vi"/);
  }
});
test('check endpoint runs the same core logic', async () => { const r = await post('/api/check', { text: 'm1nepi.com' }); assert.strictEqual(r.s, 200); assert.strictEqual(r.j.level, 'danger'); });
test('check endpoint validates input', async () => { assert.strictEqual((await post('/api/check', {})).s, 400); assert.strictEqual((await post('/api/check', { text: 'x'.repeat(5001) })).s, 400); });
test('bad JSON -> 400, oversized body -> 413/connection closed', async () => {
  assert.strictEqual((await post('/api/check', null, '{bad')).s, 400);
  const big = await post('/api/check', null, JSON.stringify({ text: 'x'.repeat(20000) })).catch(() => ({ s: 413 })); assert.strictEqual(big.s, 413);
});
test('auth verify uses Bearer /v2/me and returns uid+username', async () => {
  const r = await post('/api/auth/verify', { accessToken: 'tok_alice_000001' }); assert.strictEqual(r.s, 200); assert.deepStrictEqual(r.j, { uid: 'uid-alice', username: 'alice' });
  assert.ok(calls.some((c) => c.u === '/v2/me' && c.auth === 'Bearer tok_alice_000001'));
});
test('invalid token -> 401, malformed token -> 400', async () => {
  assert.strictEqual((await post('/api/auth/verify', { accessToken: 'tok_unknown_xyz' })).s, 401);
  assert.strictEqual((await post('/api/auth/verify', { accessToken: 5 })).s, 400);
});
test('approve: fetches payment, checks amount+memo, then approves with Key auth', async () => {
  const r = await post('/api/payments/approve', { paymentId: 'pay_good_123' }); assert.strictEqual(r.s, 200); assert.deepStrictEqual(r.j, { approved: true });
  assert.ok(calls.some((c) => c.m === 'POST' && c.u === '/v2/payments/pay_good_123/approve' && c.auth === 'Key test-key'));
});
test('approve refuses a payment that does not match the product (amount tampering)', async () => {
  const before = calls.length; const r = await post('/api/payments/approve', { paymentId: 'pay_evil_123' }); assert.strictEqual(r.s, 409);
  assert.ok(!calls.slice(before).some((c) => c.u.endsWith('/approve')));
});
test('approve validates paymentId format (no path injection)', async () => { assert.strictEqual((await post('/api/payments/approve', { paymentId: '../me' })).s, 400); });
test('complete forwards txid', async () => {
  const r = await post('/api/payments/complete', { paymentId: 'pay_good_123', txid: 'abcdef0123456789abcdef' }); assert.strictEqual(r.s, 200);
  const c = calls.find((x) => x.u === '/v2/payments/pay_good_123/complete'); assert.deepStrictEqual(JSON.parse(c.body), { txid: 'abcdef0123456789abcdef' });
  assert.strictEqual((await post('/api/payments/complete', { paymentId: 'pay_good_123', txid: 'bad txid!' })).s, 400);
});
test('incomplete payment with txid gets completed; without txid is left alone', async () => {
  assert.deepStrictEqual((await post('/api/payments/incomplete', { payment: { identifier: 'pay_good_123', transaction: { txid: 'fedcba9876543210fedcba' } } })).j, { completed: true });
  assert.deepStrictEqual((await post('/api/payments/incomplete', { payment: { identifier: 'pay_good_123' } })).j, { completed: false });
});
test('reports: verified users only, one vote per user, official domains rejected, threshold before public', async () => {
  assert.strictEqual((await post('/api/report', { accessToken: 'tok_unknown_xyz', link: 'm1nepi.com' })).s, 401);
  assert.strictEqual((await post('/api/report', { accessToken: 'tok_alice_000001', link: 'https://wallet.pinet.com' })).s, 422);
  let r = await post('/api/report', { accessToken: 'tok_alice_000001', link: 'https://login.m1nepi.com/x' }); assert.deepStrictEqual(r.j, { domain: 'm1nepi.com', reporters: 1 });
  r = await post('/api/report', { accessToken: 'tok_alice_000001', link: 'm1nepi.com' }); assert.strictEqual(r.j.reporters, 1);
  let top = JSON.parse((await get('/api/reports/top')).t); assert.deepStrictEqual(top.domains, []);
  r = await post('/api/report', { accessToken: 'tok_bob_00000002', link: 'm1nepi.com' }); assert.strictEqual(r.j.reporters, 2);
  top = JSON.parse((await get('/api/reports/top')).t); assert.deepStrictEqual(top.domains, [{ domain: 'm1nepi.com', reporters: 2 }]);
  assert.ok(!JSON.stringify(top).includes('uid-')); // uids never exposed
  assert.ok(fs.existsSync(process.env.REPORTS_FILE));
});
test('reports: per-user daily limit', async () => {
  let last; for (let i = 0; i < 21; i++) last = await post('/api/report', { accessToken: 'tok_carol_000003', link: 'scam' + i + '.xyz' });
  assert.strictEqual(last.s, 429);
});
test('static: path traversal blocked, unknown 404, unknown POST 404', async () => {
  assert.notStrictEqual((await get('/../server/server.js')).s, 200);
  assert.strictEqual(await new Promise((ok) => require('node:http').get({ host: '127.0.0.1', port: srv.address().port, path: '/%2e%2e/server/server.js' }, (r) => { r.resume(); ok(r.statusCode); })), 403);
  assert.strictEqual((await post('/api/nope', {})).s, 404);
});
test('without PI_API_KEY payment routes return 503 (no crash)', async () => {
  const S = require('../server/server.js'); const k = S.CFG.apiKey; S.CFG.apiKey = '';
  try { assert.strictEqual((await post('/api/payments/approve', { paymentId: 'pay_good_123' })).s, 503); } finally { S.CFG.apiKey = k; }
});
