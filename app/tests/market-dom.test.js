'use strict';
/* Real headless-Chrome test at 375px (Pi Browser phone width): built app + real server.js + mock Pi SDK + mock Pi Platform API.
 * Covers catalog, item, seller (verified + not verified), sell form, and a full Testnet U2A payment (approve -> complete). */
const test = require('node:test'); const assert = require('node:assert');
const http = require('node:http'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const cp = require('node:child_process');
const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME_BIN || ['google-chrome', 'chromium', 'chromium-browser'].find((b) => { try { cp.execFileSync('which', [b], { stdio: 'pipe' }); return true; } catch (e) { return false; } });
const SHOTS = process.env.CHO_SHOTS_DIR || '';

function chrome(args) {
  return new Promise((resolve, reject) => cp.execFile(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars',
    '--window-size=375,812', '--force-device-scale-factor=1'].concat(args), { encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 24 }, (e, out) => (e ? reject(e) : resolve(out))));
}
const { launch } = require('./cdp.js');
let B = null;
const READY = "document.body && document.body.getAttribute('data-ready')==='1' && !!document.body.getAttribute('data-rendered')";
async function dump(url, extraReady) {
  await B.open(url, READY + (extraReady ? ' && (' + extraReady + ')' : ''));
  await new Promise((r) => setTimeout(r, 300));
  const probe = await B.evaluate('JSON.stringify({sw: document.documentElement.scrollWidth, iw: window.innerWidth})');
  const html = await B.evaluate('document.documentElement.outerHTML');
  const p = JSON.parse(probe);
  return html.replace('<body', '<body data-probe="sw:' + p.sw + ',iw:' + p.iw + '" ');
}

const PI_MOCK = [
  "window.Pi={init:function(c){window.__piInit=c;},",
  "authenticate:function(s,cb){window.__scopes=s;return Promise.resolve({accessToken:'tok_dom_buyer01',user:{uid:'x',username:'CLIENT_SIDE_NAME_IGNORED'}});},",
  "createPayment:function(d,cb){document.documentElement.setAttribute('data-pay-req',JSON.stringify(d));cb.onReadyForServerApproval('pay_dom_000001');",
  "setTimeout(function(){cb.onReadyForServerCompletion('pay_dom_000001','txdom0123456789abcdef');},600);}};",
  "setInterval(function(){if(location.search.indexOf('e2e=buy')!==-1&&!window.__clicked){var x=document.getElementById('buy');if(x){window.__clicked=1;x.click();}}},150);"
].join('');

test('Chợ Pi at 375px in headless Chrome', { skip: !CHROME && 'Chrome not installed' }, async (t) => {
  const calls = [];
  const mock = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
      calls.push({ m: req.method, u: req.url, body });
      const j = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.url === '/v2/me') return req.headers.authorization === 'Bearer tok_dom_buyer01' ? j(200, { uid: 'uid-dom-buyer', username: 'nguoimua_test' }) : j(401, {});
      if (req.url === '/v2/payments/pay_dom_000001') return j(200, { identifier: 'pay_dom_000001', network: 'Pi Testnet', amount: 1.5, memo: 'Cho Pi Testnet #s1', metadata: { kind: 'cho-pi', listingId: 's1' }, user_uid: 'uid-dom-buyer', direction: 'user_to_app' });
      if (/\/(approve|complete)$/.test(req.url)) return j(200, {});
      j(404, {});
    });
  });
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cho-dom-'));
  cp.execFileSync('node', ['scripts/build.js'], { cwd: ROOT, env: Object.assign({}, process.env, { OUT_DIR: out, PI_SANDBOX: 'false' }), stdio: 'pipe' });
  const page = path.join(out, 'cho.html');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('https://sdk.minepi.com/pi-sdk.js', '/pi-mock.js'));
  fs.writeFileSync(path.join(out, 'pi-mock.js'), PI_MOCK);
  Object.assign(process.env, { PI_API_BASE: 'http://127.0.0.1:' + mock.address().port, PI_API_KEY: 'k-dom', REPORTS_FILE: path.join(out, 'r.json'), MARKET_FILE: path.join(out, 'm.json') });
  delete require.cache[require.resolve('../server/server.js')];
  const S = require('../server/server.js'); S._reset(); S.CFG.publicDir = out;
  const srv = S.createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/cho/';
  const noOverflow = (dom, name) => { const m = /data-probe="sw:(\d+),iw:(\d+)"/.exec(dom); assert.ok(m, name + ': width probe'); assert.strictEqual(+m[2], 375, name + ': viewport'); assert.ok(+m[1] <= 375, name + ': horizontal overflow ' + m[1] + 'px'); };
  const clean = (dom) => { const b = dom.slice(dom.indexOf('<body')); assert.ok(!/undefined|NaN|\[object/.test(b), 'no undefined/NaN in UI'); };
  B = await launch(CHROME);
  try {
    const cat = await dump(base + '#/', "!!document.querySelector('.item')");
    const initCfg = await B.evaluate('JSON.stringify(window.__piInit)'); const scopes = await B.evaluate('JSON.stringify(window.__scopes)');
    await t.test('catalog renders sample items, Testnet banner, Pi init sandbox=false + payments scope', () => {
      assert.match(cat, /data-ready="1"/); assert.match(cat, /data-view="catalog"/); clean(cat); noOverflow(cat, 'catalog');
      assert.match(cat, /TESTNET - chỉ dùng Test-π/); assert.match(cat, /Bánh tráng phơi sương/); assert.match(cat, /1\.5 Test-π/);
      assert.ok(((cat.match(/class="item"/g) || []).length) >= 8); assert.match(cat, /class="badge b-sample">MẪU/);
      assert.match(cat, /Đã đăng nhập: nguoimua_test/);
      assert.strictEqual(initCfg, '{"version":"2.0","sandbox":false}'); assert.strictEqual(scopes, '["username","payments"]'); assert.ok(!cat.includes('CLIENT_SIDE_NAME_IGNORED'));
    });
    const item = await dump(base + '#/item/s3', "!!document.getElementById('buy')");
    await t.test('item page: price, seller link, buy button, safety note', () => {
      assert.match(item, /data-view="item"/); clean(item); noOverflow(item, 'item');
      assert.match(item, /Cà phê Robusta rang mộc/); assert.match(item, /2 Test-π/); assert.match(item, /id="buy"/); assert.match(item, /href="#\/seller\/mau-ca-phe"/);
      assert.match(item, /không bao giờ gửi cụm mật khẩu ví/);
    });
    const bad = await dump(base + '#/seller/mau-canh-bao', "!!document.getElementById('badge')");
    await t.test('seller page: LinkGuard badge checklist shows the failed link check', () => {
      assert.match(bad, /data-view="seller"/); clean(bad); noOverflow(bad, 'seller');
      assert.match(bad, /<li class="fail" data-check="links_clean">/); assert.match(bad, /<li class="pass" data-check="pi_auth">/);
      assert.match(bad, /<code>https:\/\/minepi-wallet\.top\/verify<\/code>/); assert.ok(!/href="https:\/\/minepi-wallet/.test(bad), 'seller links are never clickable');
    });
    const sell = await dump(base + '#/sell');
    await t.test('sell page (signed in): profile + listing forms with Test-π price field', () => {
      assert.match(sell, /data-view="sell"/); clean(sell); noOverflow(sell, 'sell');
      assert.match(sell, /id="f-name"/); assert.match(sell, /id="f-price"/); assert.match(sell, /Đăng tin/);
    });
    const paid = await dump(base + '?e2e=buy#/item/s1', "!!document.body.getAttribute('data-paid')");
    await t.test('full Testnet payment: createPayment args, server approve, server complete, success shown', () => {
      clean(paid); noOverflow(paid, 'paid');
      const req = JSON.parse(/data-pay-req="([^"]+)"/.exec(paid)[1].replace(/&quot;/g, '"'));
      assert.deepStrictEqual(req, { amount: 1.5, memo: 'Cho Pi Testnet #s1', metadata: { kind: 'cho-pi', listingId: 's1' } });
      assert.match(paid, /data-paid="pay_dom_000001"/); assert.match(paid, /Đã hoàn tất thanh toán Testnet/);
      assert.ok(calls.some((c) => c.u === '/v2/payments/pay_dom_000001/approve'));
      const c = calls.find((x) => x.u === '/v2/payments/pay_dom_000001/complete'); assert.deepStrictEqual(JSON.parse(c.body), { txid: 'txdom0123456789abcdef' });
    });
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      for (const [name, h] of [['1-catalog', '#/'], ['2-item', '#/item/s3'], ['3-seller-unverified', '#/seller/mau-canh-bao'], ['4-sell', '#/sell'], ['5-paid', '?e2e=buy#/item/s1']])
      { await B.open(base + h, READY); await new Promise((r) => setTimeout(r, 1200)); await B.screenshot(path.join(SHOTS, name + '.png')); }
    }
  } finally { await B.close(); srv.close(); mock.close(); }
});
