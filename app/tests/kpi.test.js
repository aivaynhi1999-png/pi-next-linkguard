'use strict';
/* Anonymous KPI counting + Supabase-backed persistence, end to end through the real HTTP server (Supabase = local PostgREST emulator). */
const test = require('node:test'); const assert = require('node:assert');
const http = require('node:http'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createPostgrestMock } = require('./postgrest-mock.js');

const KEY = 'SERVICE-ROLE-KEY-FOR-TEST-ONLY';
const USERS = { tok_alice_000001: { uid: 'uid-alice', username: 'alice' } };
const piMock = http.createServer((req, res) => {
  const u = USERS[(req.headers.authorization || '').replace('Bearer ', '')];
  res.writeHead(u ? 200 : 401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(u || {}));
});
const HUMAN = 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36 PiBrowser/1.0';
const day = () => new Date().toISOString().slice(0, 10);
let S, tmp, pg, pgSrv, srv, base; const logs = [];
const origErr = console.error, origLog = console.log;

async function boot(env) {
  if (srv) await new Promise((r) => srv.close(r));
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[k];
  Object.assign(process.env, env || {});
  S._reset(); srv = S.createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
}
const get = (p, ua, extra) => fetch(base + p, { headers: Object.assign({ 'User-Agent': ua === undefined ? HUMAN : ua }, extra || {}) }).then(async (r) => ({ s: r.status, t: await r.text(), h: r.headers }));
const head = (p) => fetch(base + p, { method: 'HEAD', headers: { 'User-Agent': HUMAN } });
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json() }));
const views = () => (pg.stats[day()] || {}).cho_view || 0;

test.before(async () => {
  await new Promise((r) => piMock.listen(0, '127.0.0.1', r));
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-'));
  Object.assign(process.env, { PI_API_BASE: 'http://127.0.0.1:' + piMock.address().port, PI_API_KEY: 'k', REPORTS_FILE: path.join(tmp, 'r.json'), MARKET_FILE: path.join(tmp, 'm.json') });
  delete require.cache[require.resolve('../server/server.js')];
  S = require('../server/server.js');
  const out = path.join(tmp, 'public');
  require('node:child_process').execFileSync('node', [path.join(__dirname, '..', 'scripts', 'build.js')], { env: Object.assign({}, process.env, { OUT_DIR: out }), stdio: 'pipe' });
  S.CFG.publicDir = out;
  pg = createPostgrestMock(KEY); const l = await pg.listen(); pgSrv = l.srv; pg.url = l.url;
  console.error = (...a) => { logs.push(a.join(' ')); }; console.log = (...a) => { logs.push(a.join(' ')); };
});
test.after(async () => {
  console.error = origErr; console.log = origLog;
  if (srv) await new Promise((r) => srv.close(r)); pgSrv.close(); piMock.close();
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[k];
});

test('file backend (no env): /cho views counted for humans only, stats endpoint returns zero-filled daily aggregate', async () => {
  await boot({});
  assert.strictEqual((await get('/cho/')).s, 200); assert.strictEqual((await get('/cho')).s, 200);
  await S._counterIdle();
  assert.strictEqual((await get('/cho/', 'Googlebot/2.1')).s, 200); assert.strictEqual((await head('/cho/')).status, 200);
  assert.strictEqual((await get('/health', HUMAN)).s, 200); assert.strictEqual((await get('/api/health', HUMAN)).s, 200); assert.strictEqual((await get('/cho/', HUMAN, { DNT: '1' })).s, 200);
  await S._counterIdle();
  const st = JSON.parse((await get('/api/market/stats?days=3')).t);
  assert.strictEqual(st.days, 3); assert.strictEqual(st.daily.length, 3); assert.strictEqual(st.daily[2].day, day());
  assert.deepStrictEqual(st.daily.map((d) => d.cho_view), [0, 0, 2]); assert.deepStrictEqual(st.totals, { cho_view: 2, listing_new: 0, item_view: 0, sell_view: 0, pay_start: 0, order_completed: 0, share_copy: 0 });
  assert.ok(st.daily.every((d) => Object.keys(d).sort().join() === 'cho_view,day,item_view,listing_new,order_completed,pay_start,sell_view,share_copy'), 'aggregate only');
  assert.strictEqual(JSON.parse((await get('/api/market/stats')).t).days, 7, 'default 7 days');
  assert.strictEqual(JSON.parse((await get('/api/market/stats?days=9999')).t).days, 90, 'clamped'); assert.strictEqual(JSON.parse((await get('/api/market/stats?days=abc')).t).days, 7);
  assert.ok(!JSON.stringify(st).includes('uid') && !('seed' in st));
});

test('no cookies, no client data stored: responses set no cookie; counter rows hold only day + metric + count', async () => {
  await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });
  const r = await get('/cho/', HUMAN, { 'X-Forwarded-For': '203.0.113.9' }); await S._counterIdle();
  assert.ok(!r.h.has('set-cookie'));
  const sent = pg.requests.filter((q) => q.path === '/rpc/increment_stat');
  assert.ok(sent.length >= 1);
  assert.deepStrictEqual(Object.keys(pg.stats[day()]).sort(), ['cho_view']);
  assert.ok(!JSON.stringify([pg.stats, pg.quota, pg.tables]).includes('203.0.113.9') && !JSON.stringify(pg.stats).includes('PiBrowser'));
});

test('startup log says only which backend is active (real process); key and URL never printed', async () => {
  const { spawn } = require('node:child_process');
  const run = (env) => new Promise((resolve, reject) => {
    const cp = spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], { env: Object.assign({ PATH: process.env.PATH, PORT: '0', HOST: '127.0.0.1', REPORTS_FILE: path.join(tmp, 'rr.json'), MARKET_FILE: path.join(tmp, 'mm.json') }, env) });
    let out = ''; const done = () => { cp.kill(); resolve(out); };
    cp.stdout.on('data', (d) => { out += d; if (/storage backend/.test(out)) done(); }); cp.stderr.on('data', (d) => { out += d; });
    cp.on('error', reject); setTimeout(done, 5000);
  });
  const sb = await run({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });
  assert.match(sb, /storage backend: supabase/); assert.ok(!sb.includes(KEY) && !sb.includes(pg.url));
  assert.match(await run({}), /storage backend: file/);
  const r = await (async () => { await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY }); return get('/api/market/listings'); })();
  assert.strictEqual(r.s, 200); assert.ok(!r.t.includes(KEY) && !logs.join(' | ').includes(KEY));
});

test('persistence: sellers + listings written to Supabase survive a full server restart; listing_new counted; stats via REST', async () => {
  await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });
  const sp = await post('/api/market/sellers/me', { accessToken: 'tok_alice_000001', displayName: 'Alice Handmade', area: 'Huế', bio: 'Đồ đan len', contact: 'Nhắn trong app' });
  assert.strictEqual(sp.s, 200);
  const li = await post('/api/market/listings', { testOnlyAck: true, accessToken: 'tok_alice_000001', title: 'Khăn len đan tay', description: 'Len cotton mềm, dài 1m6', category: 'fashion', kind: 'goods', price: 1.25, area: 'Huế' });
  assert.strictEqual(li.s, 200); await S._counterIdle();
  assert.strictEqual(pg.tables.cho_listings.length, 1); assert.strictEqual(pg.tables.cho_sellers.length, 1);
  assert.strictEqual((pg.stats[day()] || {}).listing_new, 1);
  await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });   // "redeploy": brand new process state, same database
  const after = JSON.parse((await get('/api/market/listings?cat=fashion')).t);
  assert.ok(after.items.some((i) => i.id === li.j.id && i.seller.verified === true), 'listing + seller survive restart');
  const st = JSON.parse((await get('/api/market/stats?days=7')).t);
  assert.strictEqual(st.sellers, 1); assert.strictEqual(st.listings, 1); assert.strictEqual(st.totals.listing_new, 1); assert.strictEqual(st.daily[6].listing_new, 1);
  assert.ok(Object.keys(st).every((k) => ['sellers', 'listings', 'ordersApproved', 'ordersCompleted', 'days', 'timezone', 'daily', 'totals'].includes(k)));
});

test('community reports persist in Supabase and are reloaded after restart; per-user daily limit is atomic', async () => {
  await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });
  assert.strictEqual((await post('/api/report', { accessToken: 'tok_alice_000001', link: 'https://scam-pi-claim.example.net/x' })).s, 200);
  assert.strictEqual(pg.tables.lg_domains.length, 1);
  await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });
  assert.strictEqual((await post('/api/report', { accessToken: 'tok_alice_000001', link: 'https://scam-pi-claim.example.net/y' })).j.reporters, 1, 'same user still counts once');
  assert.ok(Object.keys(pg.quota).some((k) => /^report:[0-9a-f]{16}:/.test(k)) && !Object.keys(pg.quota).some((k) => k.includes('uid-alice')), 'quota keys use a hash, never the raw uid');
});

test('counting failures never break page responses; storage outage on API gives 502 without leaking details', async () => {
  await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });
  await get('/api/market/config');   // warm: reports cache loaded
  pg.setDown(true);
  const r = await get('/cho/'); assert.strictEqual(r.s, 200); assert.match(r.t, /Chợ Pi/); await S._counterIdle();
  assert.strictEqual((await get('/health')).s, 200);
  const api = await get('/api/market/listings'); assert.strictEqual(api.s, 502); assert.ok(!api.t.includes(KEY) && !api.t.includes(pg.url));
  pg.setDown(false);
  assert.strictEqual((await get('/api/market/listings')).s, 200);
});

test('database outage at startup cannot overwrite stored reports with an empty cache (fail closed, then recover)', async () => {
  await boot({ SUPABASE_URL: pg.url, SUPABASE_SERVICE_ROLE_KEY: KEY });
  const before = JSON.stringify(pg.tables.lg_domains);
  pg.setDown(true);
  assert.strictEqual((await post('/api/report', { accessToken: 'tok_alice_000001', link: 'https://another-scam.example.org/' })).s, 502);
  pg.setDown(false);
  assert.strictEqual(JSON.stringify(pg.tables.lg_domains), before);
  assert.strictEqual((await post('/api/report', { accessToken: 'tok_alice_000001', link: 'https://another-scam.example.org/' })).s, 200);
  assert.strictEqual(pg.tables.lg_domains.length, 2);
});

test('/privacy states anonymous aggregate counting (EN + VI): no cookies, no personal data', async () => {
  await boot({});
  const t = (await get('/privacy')).t;
  assert.match(t, /Anonymous aggregate counting/); assert.match(t, /no cookies|set no cookies/i); assert.match(t, /do not store IP addresses/);
  assert.match(t, /Đếm ẩn danh theo ngày/); assert.match(t, /không đặt cookie, không lưu địa chỉ IP/);
  assert.match(t, /Supabase/);
});
