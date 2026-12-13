'use strict';
/* Real headless-Chrome test: built app + real server.js + mock Pi SDK (window.Pi) + mock Pi Platform API. Skips if Chrome is absent. */
const test = require('node:test'); const assert = require('node:assert');
const http = require('node:http'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const cp = require('node:child_process');
const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME_BIN || ['google-chrome', 'chromium', 'chromium-browser'].find((b) => { try { cp.execFileSync('which', [b], { stdio: 'pipe' }); return true; } catch (e) { return false; } });

function dump(url, budget) {
  return new Promise((resolve, reject) => cp.execFile(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--virtual-time-budget=' + (budget || 6000), '--dump-dom', url],
    { encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 24 }, (e, out) => (e ? reject(e) : resolve(out))));
}

test('browser flows', { skip: !CHROME && 'Chrome not installed' }, async (t) => {
  const mock = http.createServer((req, res) => { res.writeHead(req.url === '/v2/me' && req.headers.authorization === 'Bearer tok_dom_000001' ? 200 : 401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ uid: 'uid-dom', username: 'domtester' })); });
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-dom-'));
  cp.execFileSync('node', ['scripts/build.js'], { cwd: ROOT, env: Object.assign({}, process.env, { OUT_DIR: out }), stdio: 'pipe' });
  // swap the remote Pi SDK for a local mock (the test must be offline + deterministic)
  const idx = path.join(out, 'index.html');
  fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace('https://sdk.minepi.com/pi-sdk.js', 'pi-mock.js'));
  fs.writeFileSync(path.join(out, 'pi-mock.js'), "window.Pi={init:function(c){window.__piInit=c;},authenticate:function(s,cb){return Promise.resolve({accessToken:'tok_dom_000001',user:{uid:'x',username:'CLIENT_SIDE_NAME_IGNORED'}});},createPayment:function(){}};");
  process.env.PI_API_BASE = 'http://127.0.0.1:' + mock.address().port; process.env.PI_API_KEY = 'k'; process.env.REPORTS_FILE = path.join(out, 'r.json');
  delete require.cache[require.resolve('../server/server.js')];
  const S = require('../server/server.js'); S.CFG.publicDir = out;
  const srv = S.createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  try {
    const dom = await dump(base + '/?check=' + encodeURIComponent('Verify KYC now at https://minepi-kyc.top and type your passphrase'));
    await t.test('app booted, no undefined/NaN', () => { assert.match(dom, /data-ready="1"/); assert.ok(!/undefined|NaN|\[object/.test(dom.slice(dom.indexOf('<body')))); });
    await t.test('?check= runs the checker and shows DANGER with reasons', () => {
      assert.match(dom, /class="result lv-danger"/); assert.match(dom, /DANGER - likely scam/); assert.match(dom, /Imitates the official domain minepi\.com/);
    });
    await t.test('Pi sign-in is verified server-side (username comes from /v2/me, not the client)', () => {
      assert.match(dom, /Signed in as domtester/); assert.ok(!dom.includes('CLIENT_SIDE_NAME_IGNORED'));
    });
    await t.test('report button enabled after sign-in when a bad link is present', () => { assert.match(dom, /<button id="report" type="button" data-i18n="reportBtn">/); });
    await t.test('quiz rendered with 3 answers', () => { const m = dom.match(/class="ans( right)?"/g) || []; assert.strictEqual(m.length, 3); });
    const xss = await dump(base + '/?check=' + encodeURIComponent('<img src=x onerror=alert(1)> m1nepi.com'));
    await t.test('user input is rendered as text (no markup injection)', () => { assert.ok(!/<img src="?x/.test(xss)); assert.match(xss, /lv-danger/); });
  } finally { srv.close(); mock.close(); }
});
