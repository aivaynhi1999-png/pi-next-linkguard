'use strict';
/* Legal-safety (sandbox repositioning) checks for Chợ Pi. */
const test = require('node:test'); const assert = require('node:assert');
const http = require('node:http'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');

const APP = path.join(__dirname, '..'), REPO = path.join(APP, '..');
const BANNER = 'Tin chỉ để thử nghiệm, không giao hàng/dịch vụ thật, Test-π không có giá trị';
const POS = 'Sandbox thử luồng Pi SDK. Không giao dịch hàng hóa/dịch vụ thật';
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const USERS = { tok_alice_000001: { uid: 'uid-alice', username: 'alice' } };
const mock = http.createServer((req, res) => {
  const u = USERS[(req.headers.authorization || '').replace('Bearer ', '')];
  res.writeHead(u ? 200 : 401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(u || {}));
});
let srv, base, tmp, S;
test.before(async () => {
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-'));
  Object.assign(process.env, { PI_API_BASE: 'http://127.0.0.1:' + mock.address().port, PI_API_KEY: 'k', REPORTS_FILE: path.join(tmp, 'r.json'), MARKET_FILE: path.join(tmp, 'm.json') });
  delete require.cache[require.resolve('../server/server.js')];
  S = require('../server/server.js');
  const out = path.join(tmp, 'public');
  require('node:child_process').execFileSync('node', [path.join(APP, 'scripts', 'build.js')], { env: Object.assign({}, process.env, { OUT_DIR: out }), stdio: 'pipe' });
  S.CFG.publicDir = out;
  srv = S.createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
});
test.after(() => { srv.close(); mock.close(); });
const get = (p, method) => fetch(base + p, { method: method || 'GET' }).then(async (r) => ({ s: r.status, t: await r.text() }));
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json() }));
const bannerCount = (html) => html.split(BANNER).length - 1;

test('fixed sandbox banner is on every /cho/ page: /cho, /cho/, /cho/terms, /privacy, /terms (and their aliases)', async () => {
  for (const p of ['/cho', '/cho/', '/cho/terms', '/cho/terms/', '/privacy', '/privacy/', '/privacy-policy', '/terms', '/terms/', '/terms-of-service']) {
    const r = await get(p); assert.strictEqual(r.s, 200, p);
    assert.strictEqual(bannerCount(r.t), 1, p + ' banner exactly once');
    assert.match(r.t, /id="sandbox-banner"[^>]*role="alert"/, p + ' banner element');
  }
  assert.strictEqual((await get('/cho/terms', 'HEAD')).s, 200);
});

test('/cho/terms returns 200 with the sandbox terms content (VI + EN) and links back to /cho/', async () => {
  const r = await get('/cho/terms'); assert.strictEqual(r.s, 200);
  for (const re of [/Chỉ để thử nghiệm/, /Test-π không có giá trị/, /Không có hàng hóa, dịch vụ hay giao hàng thật/, /Không chịu trách nhiệm/, /Nội dung bị cấm/, /Dữ liệu có thể bị xóa bất cứ lúc nào/,
    /Testing only/, /Test-π has no value/, /No real goods, services or delivery/, /No liability/, /Prohibited content/, /Data may be deleted at any time/, /href="\/cho\/"/]) assert.match(r.t, re);
  assert.ok(!/<script>(?!\s*<\/script>)/.test(r.t), 'no inline script');
});

test('sandbox terms are linked from the footer of every page (/cho/, /privacy, /terms, /cho/terms)', async () => {
  for (const p of ['/cho/', '/privacy', '/terms', '/cho/terms']) assert.match((await get(p)).t, /href="\/cho\/terms"/, p);
});

test('repositioning: title, meta description and hero say "Sandbox thử luồng Pi SDK. Không giao dịch hàng hóa/dịch vụ thật"', async () => {
  const html = (await get('/cho/')).t;
  assert.ok(html.includes('<title>Chợ Pi Sandbox (Testnet) - ' + POS + '</title>'));
  assert.match(html, new RegExp('<meta name="description" content="[^"]*' + POS.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.ok(html.includes('data-i18n="tagline">' + POS + '</p>'));
  assert.ok(read('CHO_PI_README.md').includes(POS));
  assert.ok(read('APP_GROWTH_CHO_PI_DRAFT.md').includes(POS));
  assert.ok(!/goods and services priced in Pi/i.test(read('APP_GROWTH_CHO_PI_DRAFT.md')));
});

test('sample listings are labelled "MẪU – Tin thử #n" and carry no real goods/services or delivery wording', async () => {
  const seed = JSON.parse(read('app/src/market-seed.json'));
  seed.listings.forEach((l, i) => { assert.strictEqual(l.title, 'MẪU – Tin thử #' + (i + 1)); assert.match(l.description, /Không giao hàng\/dịch vụ thật/); });
  seed.sellers.forEach((s) => assert.match(s.displayName, /^MẪU – Hồ sơ thử/));
  const all = JSON.stringify(seed);
  assert.ok(!/giao toàn quốc|giao hàng toàn quốc|bàn giao|sau buổi học/i.test(all));
  const api = JSON.parse((await get('/api/market/listings')).t);
  assert.ok(api.items.length >= 8 && api.items.every((i) => i.sample && /^MẪU – Tin thử #\d+$/.test(i.title)));
});

test('no "giao toàn quốc" or "Đăng bán" anywhere in the repository (tracked sources, docs, tests)', () => {
  const bad = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      if (['node_modules', '.git', 'public', 'data', 'screens'].includes(f)) continue;
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { walk(p); continue; }
      if (/\.(png|jpg|mp4|zip)$/.test(f) || p === __filename) continue;
      const s = fs.readFileSync(p, 'utf8');
      if (/giao toàn quốc/i.test(s) || s.includes('Đăng bán')) bad.push(path.relative(REPO, p));
    }
  })(REPO);
  assert.deepStrictEqual(bad, []);
  const cho = (read('app/src/cho.html') + read('app/src/cho.js'));
  assert.ok(cho.includes('Đăng tin thử'));
  assert.ok(cho.includes('Tôi hiểu đây là tin thử, không giao dịch thật'));
});

test('client: the test-listing form has a required checkbox and sends testOnlyAck only when ticked', () => {
  const js = read('app/src/cho.js');
  assert.match(js, /ack\.type = 'checkbox'; ack\.id = 'f-ack'; ack\.required = true/);
  assert.match(js, /if \(!ack\.checked\) \{ r2\.className = 'err'/);
  assert.match(js, /testOnlyAck: true/);
});

test('server: posting a test listing without testOnlyAck === true is rejected (422 ack_required); with it, accepted', async () => {
  assert.strictEqual((await post('/api/market/sellers/me', { accessToken: 'tok_alice_000001', displayName: 'Hồ sơ thử Alice', area: 'Huế', bio: 'Hồ sơ thử', contact: 'Nhắn trong app' })).s, 200);
  const base_ = { accessToken: 'tok_alice_000001', title: 'Tin thử của Alice', description: 'Nội dung tin thử đủ dài', category: 'home', kind: 'goods', price: 1, area: 'Huế' };
  for (const ack of [undefined, false, 'true', 1, null, 'yes']) {
    const body = Object.assign({}, base_); if (ack !== undefined) body.testOnlyAck = ack;
    const r = await post('/api/market/listings', body);
    assert.strictEqual(r.s, 422, 'ack=' + JSON.stringify(ack)); assert.ok(r.j.details.includes('ack_required'), 'ack=' + JSON.stringify(ack));
  }
  assert.strictEqual(JSON.parse((await get('/api/market/stats')).t).listings, 0, 'nothing stored by rejected posts');
  const ok = await post('/api/market/listings', Object.assign({ testOnlyAck: true }, base_));
  assert.strictEqual(ok.s, 200);
  assert.strictEqual(JSON.parse((await get('/api/market/stats')).t).listings, 1);
});
