'use strict';
/* LinkGuard backend - Node >= 18, zero dependencies.
 * - Serves ./public
 * - Verifies Pi users server-side via Platform API /v2/me (never trusts client-sent usernames)
 * - U2A "support" payment: approve/complete via Platform API with the server API key (env PI_API_KEY, never in the repo)
 * - Community reports of suspicious domains (one vote per verified user per domain; shown only after >= MIN_REPORTERS users)
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const { createMarket } = require('./market.js');
const { createStore, createCounter, isCountableView } = require('./store.js');

const CFG = {
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  apiBase: (process.env.PI_API_BASE || 'https://api.minepi.com').replace(/\/+$/, ''),
  apiKey: process.env.PI_API_KEY || '',
  supportAmount: parseFloat(process.env.SUPPORT_AMOUNT || '0.1'),
  dataFile: process.env.REPORTS_FILE || path.join(__dirname, '..', 'data', 'reports.json'),
  publicDir: path.join(__dirname, '..', 'public'),
  minReporters: parseInt(process.env.MIN_REPORTERS || '3', 10),
  maxReportsPerDay: 20,
  // Chợ Pi (Testnet). Optional separate key for a Testnet-registered Pi app; falls back to PI_API_KEY. Never logged.
  choApiKey: process.env.CHO_PI_API_KEY || '',
  marketFile: process.env.MARKET_FILE || path.join(__dirname, '..', 'data', 'market.json')
};
const MEMO = 'Support LinkGuard safety checks';
const ID_RX = /^[A-Za-z0-9_-]{6,128}$/;
const TXID_RX = /^[A-Za-z0-9]{16,128}$/;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://sdk.minepi.com; connect-src 'self' https://*.minepi.com; img-src 'self' data:; style-src 'self'; frame-ancestors https://*.minepi.com https://*.pinet.com 'self'; base-uri 'none'; form-action 'self'"
};

/* ---------------- storage ----------------
 * Supabase (env SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY, server-side only) or the local JSON file fallback. See server/store.js.
 * Community-report domains are cached in memory (reportedDomains() is synchronous) and written through on every change. */
let DB = { domains: {} };
let REPORTS_STORE = null, MSTORE = null, COUNTER = null, reportsLoaded = false;
const makeStore = (file) => createStore({ env: process.env, file });
function reportsStore() { return REPORTS_STORE || (REPORTS_STORE = makeStore(CFG.dataFile)); }
function marketStore() { return MSTORE || (MSTORE = makeStore(CFG.marketFile)); }
function counter() { return COUNTER || (COUNTER = createCounter(marketStore())); }
async function ensureReports() {
  if (reportsLoaded) return;
  const rows = await reportsStore().list('domains');
  DB.domains = {}; rows.forEach((r) => { DB.domains[r.id] = r.data; });
  reportsLoaded = true;   // only after a successful load, so a database outage can never overwrite stored reports with an empty cache
}
const userKey = (uid) => require('node:crypto').createHash('sha256').update(String(uid)).digest('hex').slice(0, 16);
async function recordPayment(id, status) {   // bookkeeping only: a storage hiccup must not undo a payment already processed by Pi
  try { await reportsStore().put('payments', id, { status, at: Date.now() }); } catch (e) { console.error('storage: payment record failed'); }
}

/* ---------------- Pi Platform API ---------------- */
async function piApi(method, p, { bearer, body, apiKey } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const key = apiKey || CFG.apiKey;
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  else {
    if (!key) { const e = new Error('server not configured: PI_API_KEY missing'); e.status = 503; throw e; }
    headers.Authorization = 'Key ' + key;
  }
  const res = await fetch(CFG.apiBase + p, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  const text = await res.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
  if (!res.ok) { const e = new Error('pi api ' + res.status); e.status = res.status === 401 ? 401 : 502; throw e; }
  return json;
}
async function verifyUser(accessToken) {
  if (typeof accessToken !== 'string' || accessToken.length < 10 || accessToken.length > 4096) { const e = new Error('bad token'); e.status = 400; throw e; }
  const me = await piApi('GET', '/v2/me', { bearer: accessToken });
  if (!me || typeof me.uid !== 'string') { const e = new Error('bad /me payload'); e.status = 502; throw e; }
  return { uid: me.uid, username: typeof me.username === 'string' ? me.username : null };
}

/* ---------------- helpers ---------------- */
/* ---------------- Chợ Pi (Testnet marketplace) ---------------- */
function reportedDomains() {
  return Object.keys(DB.domains).filter((k) => DB.domains[k].reporters.length >= CFG.minReporters);
}
let MARKET = null;
function market() {
  if (!MARKET) MARKET = createMarket({ piApi: (m, p, o) => piApi(m, p, Object.assign({}, o, { apiKey: CFG.choApiKey || undefined })),
    verifyUser, reportedDomains, store: marketStore(), count: (m) => counter().count(m) });
  return MARKET;
}

function send(res, status, obj, extra) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, SEC_HEADERS, extra || {}));
  res.end(body);
}
function readBody(req, limit = 8192) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(Object.assign(new Error('bad json'), { status: 400 })); } });
    req.on('error', reject);
  });
}
function today() { return new Date().toISOString().slice(0, 10); }

/* ---------------- routes ---------------- */
const routes = {
  'GET /api/health': async () => ({ ok: true, configured: !!CFG.apiKey }),
  'POST /api/check': async (b) => {
    if (typeof b.text !== 'string' || b.text.length > 5000) throw Object.assign(new Error('text required (<=5000 chars)'), { status: 400 });
    return core.checkMessage(b.text);
  },
  'POST /api/auth/verify': async (b) => verifyUser(b.accessToken),
  'POST /api/payments/approve': async (b) => {
    if (!ID_RX.test(String(b.paymentId || ''))) throw Object.assign(new Error('bad paymentId'), { status: 400 });
    const p = await piApi('GET', '/v2/payments/' + b.paymentId);
    // Never approve a payment we did not ask for: amount + memo must match our support product exactly.
    if (!p || Number(p.amount) !== CFG.supportAmount || p.memo !== MEMO) throw Object.assign(new Error('payment does not match product'), { status: 409 });
    await piApi('POST', '/v2/payments/' + b.paymentId + '/approve');
    await recordPayment(b.paymentId, 'approved');
    return { approved: true };
  },
  'POST /api/payments/complete': async (b) => {
    if (!ID_RX.test(String(b.paymentId || '')) || !TXID_RX.test(String(b.txid || ''))) throw Object.assign(new Error('bad paymentId/txid'), { status: 400 });
    await piApi('POST', '/v2/payments/' + b.paymentId + '/complete', { body: { txid: b.txid } });
    await recordPayment(b.paymentId, 'completed');
    return { completed: true };
  },
  'POST /api/payments/incomplete': async (b) => {
    const p = b.payment || {};
    if (p.metadata && p.metadata.kind === 'cho-pi') return market().handle('POST', '/api/market/orders/incomplete', null, async () => b); // network lock lives there
    const id = String(p.identifier || ''), txid = p.transaction && String(p.transaction.txid || '');
    if (!ID_RX.test(id)) throw Object.assign(new Error('bad payment'), { status: 400 });
    if (txid && TXID_RX.test(txid)) { await piApi('POST', '/v2/payments/' + id + '/complete', { body: { txid } }); return { completed: true }; }
    return { completed: false };
  },
  'POST /api/report': async (b) => {
    const user = await verifyUser(b.accessToken);
    const verdict = core.checkLink(String(b.link || ''));
    if (!verdict.host) throw Object.assign(new Error('bad link'), { status: 400 });
    if (verdict.level === 'safe') throw Object.assign(new Error('official domains cannot be reported'), { status: 422 });
    await ensureReports();
    if ((await reportsStore().incrQuota('report:' + userKey(user.uid) + ':' + today())) > CFG.maxReportsPerDay) throw Object.assign(new Error('daily report limit reached'), { status: 429 });
    const reg = core.registrable(verdict.host);
    const d = DB.domains[reg] || (DB.domains[reg] = { reporters: [], first: Date.now() });
    if (d.reporters.indexOf(user.uid) === -1) { d.reporters.push(user.uid); await reportsStore().put('domains', reg, d); }
    return { domain: reg, reporters: d.reporters.length };
  },
  'GET /api/reports/top': async () => {
    await ensureReports();
    const list = Object.keys(DB.domains).map((k) => ({ domain: k, reporters: DB.domains[k].reporters.length }))
      .filter((x) => x.reporters >= CFG.minReporters).sort((a, b) => b.reporters - a.reporters).slice(0, 50);
    return { minReporters: CFG.minReporters, domains: list };   // uids are never exposed
  }
};

function serveStatic(req, res) {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(CFG.publicDir, p));
  if (!file.startsWith(CFG.publicDir + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, SEC_HEADERS); return res.end('not found'); }
    res.writeHead(200, Object.assign({ 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300' }, SEC_HEADERS));
    res.end(buf);
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    const pathname = req.url.split('?')[0];
    // Pi domain verification: serve the validation key from env at runtime (plain text, 200 when set).
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/validation-key.txt') {
      const vk = (process.env.PI_VALIDATION_KEY || '').trim();
      let body = vk;
      if (!body) { try { body = fs.readFileSync(path.join(CFG.publicDir, 'validation-key.txt'), 'utf8').trim(); } catch (e) { body = ''; } }
      if (body) {
        res.writeHead(200, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, SEC_HEADERS));
        return res.end(req.method === 'HEAD' ? undefined : body);
      }
      res.writeHead(404, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, SEC_HEADERS));
      return res.end('PI_VALIDATION_KEY not set');
    }
    // Privacy policy + Terms of Service for the Developer Console listing: bilingual EN/VI, served from src (no build needed).
    const legal = { '/privacy': 'privacy-route.html', '/privacy/': 'privacy-route.html', '/privacy-policy': 'privacy-route.html',
      '/terms': 'terms-route.html', '/terms/': 'terms-route.html', '/terms-of-service': 'terms-route.html' }[pathname];
    if ((req.method === 'GET' || req.method === 'HEAD') && legal) {
      let html;
      try { html = fs.readFileSync(path.join(__dirname, '..', 'src', legal)); }
      catch (e) { res.writeHead(404, SEC_HEADERS); return res.end('not found'); }
      res.writeHead(200, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' }, SEC_HEADERS));
      return res.end(req.method === 'HEAD' ? undefined : html);
    }
    // Chợ Pi sandbox terms (static, bilingual), served from src.
    if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/cho/terms' || pathname === '/cho/terms/')) {
      let html;
      try { html = fs.readFileSync(path.join(__dirname, '..', 'src', 'cho-terms.html')); }
      catch (e) { res.writeHead(404, SEC_HEADERS); return res.end('not found'); }
      res.writeHead(200, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' }, SEC_HEADERS));
      return res.end(req.method === 'HEAD' ? undefined : html);
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/cho' || pathname === '/cho/')) {
      if (isCountableView(req)) { try { counter().count('cho_view'); } catch (e) { /* counting must never affect the page */ } }   // anonymous daily aggregate: no cookie, no IP, no UA stored
      req.url = '/cho.html'; return serveStatic(req, res);
    }
    if (pathname.indexOf('/api/market/') === 0) {
      try {
        const q = new URLSearchParams(req.url.split('?')[1] || '');
        await ensureReports();
        const out = await market().handle(req.method, pathname, q, () => readBody(req));
        if (out === undefined) return send(res, 404, { error: 'not found' });
        return send(res, 200, out);
      } catch (e) {
        if (e.storage) console.error('storage error on market route');   // never log keys or URLs
        return send(res, e.status || 500, Object.assign({ error: e.status ? e.message : 'internal error' }, e.details ? { details: e.details } : {}));
      }
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/health') {
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, SEC_HEADERS));
      return res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true }));
    }
    const key = req.method + ' ' + pathname;
    const h = routes[key];
    if (!h) { if (req.method === 'GET') return serveStatic(req, res); return send(res, 404, { error: 'not found' }); }
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      send(res, 200, await h(body));
    } catch (e) {
      if (e.storage) console.error('storage error on route');
      send(res, e.status || 500, { error: e.status ? e.message : 'internal error' });
    }
  });
}

if (require.main === module) {
  createServer().listen(CFG.port, CFG.host, () => console.log('LinkGuard on :' + CFG.port + (CFG.apiKey ? '' : ' (PI_API_KEY not set: payments disabled)') + ' | storage backend: ' + marketStore().backend));
}
module.exports = { createServer, CFG, MEMO, _reset: () => { DB = { domains: {}, payments: {} }; MARKET = null; REPORTS_STORE = null; MSTORE = null; COUNTER = null; reportsLoaded = false; },
  _counterIdle: () => counter().idle() };
