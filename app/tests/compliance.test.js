'use strict';
/* Compliance + secret hygiene for Chợ Pi. Fails the build if UI ships banned content or anything key-like is committed. */
const test = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const path = require('node:path');
const M = require('../src/market-core.js');
const APP = path.join(__dirname, '..'), REPO = path.join(APP, '..');

function walk(d, out) {
  for (const f of fs.readdirSync(d)) {
    if (['node_modules', '.git', 'public', 'data', 'screens', 'dist'].includes(f)) continue;
    const p = path.join(d, f); const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out); else if (st.size < 2e6 && !/\.(png|jpg|mp4|zip)$/.test(f)) out.push(p);
  }
  return out;
}
const FILES = walk(REPO, []);

test('UI sources contain zero banned strings (fiat quotes, conversion, P2P Pi, exchanges, bill payment)', () => {
  for (const f of ['cho.html', 'cho.js', 'cho.css', 'market-seed.json']) {
    fs.readFileSync(path.join(APP, 'src', f), 'utf8').split('\n').forEach((line, i) => assert.deepStrictEqual(M.findForbidden(line), [], f + ':' + (i + 1)));
  }
});
test('market UI: no innerHTML, no window.open, no external hrefs besides the Pi SDK', () => {
  const js = fs.readFileSync(path.join(APP, 'src', 'cho.js'), 'utf8'), html = fs.readFileSync(path.join(APP, 'src', 'cho.html'), 'utf8');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|window\.open|eval\(/.test(js));
  assert.ok(!/https?:\/\//.test(js), 'no hard-coded external URLs in cho.js');
  const ext = (html.match(/(?:src|href)="(https?:[^"]+)"/g) || []); assert.deepStrictEqual(ext, ['src="https://sdk.minepi.com/pi-sdk.js"']);
  assert.ok(!/<script>(?!\s*<\/script>)/.test(html), 'no inline scripts (CSP)');
});
test('Testnet lock cannot be switched by env or config', () => {
  const core = fs.readFileSync(path.join(APP, 'src', 'market-core.js'), 'utf8'), srv = fs.readFileSync(path.join(APP, 'server', 'market.js'), 'utf8');
  assert.match(core, /var ALLOWED_NETWORK = 'Pi Testnet';/);
  assert.ok(!/ALLOWED_NETWORK\s*=/.test(srv), 'server never reassigns the network');
  assert.ok(!/process\.env/.test(srv), 'market routes read no env');
  for (const r of ['orders/approve', 'orders/complete', 'orders/incomplete']) assert.ok(srv.includes(r));
  assert.strictEqual((srv.match(/fetchTestnetPayment\(/g) || []).length, 4, 'approve/complete/incomplete all go through the lock (+1 definition)');
});
test('no secrets committed: key-like tokens, .env files, PI_API_KEY values, key logging', () => {
  // pattern assembled from parts so this file does not trip scripts/lint.js itself
  const KEYLIKE = new RegExp(['sk' + '_live_', 'gh' + 'p_[A-Za-z0-9]{20,}', 'gh' + 'o_[A-Za-z0-9]{20,}', '-----BEGIN [A-Z ]*PRIV' + 'ATE KEY', 'AK' + 'IA[0-9A-Z]{16}', 'xo' + 'x[bp]-[A-Za-z0-9-]{10,}'].join('|'));
  const LONG = /['"][a-z0-9]{48,}['"]/; // Pi server API keys are long lowercase alnum strings
  const envVal = process.env.PI_API_KEY && process.env.PI_API_KEY.length > 20 ? process.env.PI_API_KEY : null;
  for (const f of FILES) {
    const rel = path.relative(REPO, f), s = fs.readFileSync(f, 'utf8');
    if (rel.endsWith('compliance.test.js') || rel.endsWith(path.join('scripts', 'lint.js'))) continue;
    assert.ok(!KEYLIKE.test(s), 'secret-like token in ' + rel);
    assert.ok(!LONG.test(s), 'long key-like literal in ' + rel);
    if (envVal) assert.ok(!s.includes(envVal), 'PI_API_KEY value found in ' + rel);
    assert.ok(!/console\.(log|info|warn|error)\([^)]*(apiKey|API_KEY|choApiKey)\s*[,)]/.test(s), 'key logged in ' + rel);
  }
  const envFiles = FILES.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith('.env.example'));
  assert.deepStrictEqual(envFiles, []);
  const ex = fs.readFileSync(path.join(REPO, '.env.example'), 'utf8');
  for (const line of ex.split('\n')) { const m = /^(\w*KEY\w*)=(.*)$/.exec(line.trim()); if (m) assert.ok(!m[2] || /^<.*>$/.test(m[2]), m[1] + ' must be empty/placeholder in .env.example'); }
});
