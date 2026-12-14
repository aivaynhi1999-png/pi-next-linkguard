'use strict';
/* Local demo without any real Pi key: mock Pi Platform API (Testnet payments) + real server.js.
 *   node scripts/dev-mock.js   -> http://127.0.0.1:3000/cho/
 * Every payment id starting with "pay_main" is reported as Mainnet ("Pi Network") to demonstrate the hard lock. */
const http = require('node:http'); const path = require('node:path'); const os = require('node:os'); const fs = require('node:fs');
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'market-seed.json'), 'utf8'));
const MOCK_PORT = parseInt(process.env.MOCK_PORT || '3999', 10);
const mock = http.createServer((req, res) => {
  const j = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/v2/me') return /^Bearer tok_/.test(req.headers.authorization || '') ? j(200, { uid: 'uid-' + req.headers.authorization.slice(11), username: 'demo_' + req.headers.authorization.slice(11, 17) }) : j(401, {});
  let m = /^\/v2\/payments\/([^/]+)$/.exec(req.url);
  if (m) { const lid = (m[1].split('__')[1] || 's1'); const l = seed.listings.find((x) => x.id === lid) || seed.listings[0];
    return j(200, { identifier: m[1], network: m[1].indexOf('pay_main') === 0 ? 'Pi Network' : 'Pi Testnet', amount: l.price, memo: 'Cho Pi Testnet #' + l.id, metadata: { kind: 'cho-pi', listingId: l.id }, user_uid: 'uid-buyer', direction: 'user_to_app' }); }
  if (/\/(approve|complete)$/.test(req.url)) return j(200, { ok: true });
  j(404, {});
});
mock.listen(MOCK_PORT, '127.0.0.1', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cho-dev-'));
  Object.assign(process.env, { PI_API_BASE: 'http://127.0.0.1:' + MOCK_PORT, PI_API_KEY: 'local-dev-not-a-real-key', REPORTS_FILE: path.join(tmp, 'r.json'), MARKET_FILE: path.join(tmp, 'm.json') });
  require('child_process').execFileSync('node', [path.join(__dirname, 'build.js')], { stdio: 'inherit' });
  const S = require('../server/server.js');
  S.createServer().listen(parseInt(process.env.PORT || '3000', 10), '127.0.0.1', () => console.log('Chợ Pi demo (mock Pi API) on http://127.0.0.1:' + (process.env.PORT || 3000) + '/cho/'));
});
