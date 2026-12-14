'use strict';
/* Minimal in-memory PostgREST emulator for the Chợ Pi storage adapter tests (not a test file itself). */
const http = require('node:http');

function createPostgrestMock(key) {
  const tables = {}; const quota = {}; const stats = {}; const requests = [];
  const TABLES = ['cho_sellers', 'cho_listings', 'cho_orders', 'lg_domains', 'lg_payments'];
  TABLES.forEach((t) => { tables[t] = []; });
  let failNext = 0, down = false;
  function handle(method, urlStr, headers, bodyText) {
    const u = new URL(urlStr, 'http://x'); const p = u.pathname.replace(/^\/rest\/v1/, ''); const q = u.searchParams;
    requests.push({ method, path: p, query: u.search, headers });
    const json = (status, obj, h) => ({ status, body: obj === undefined ? '' : JSON.stringify(obj), headers: Object.assign({ 'content-type': 'application/json' }, h || {}) });
    if (down) return json(503, { message: 'down' });
    if (failNext > 0) { failNext--; return json(500, { message: 'boom' }); }
    if (headers.apikey !== key) return json(401, { message: 'Invalid API key' });
    const body = bodyText ? JSON.parse(bodyText) : undefined;
    let m;
    if ((m = /^\/rpc\/(increment_stat|increment_quota)$/.exec(p)) && method === 'POST') {
      if (m[1] === 'increment_stat') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(body.p_day) || !body.p_metric) return json(400, {});
        const d = stats[body.p_day] || (stats[body.p_day] = {}); d[body.p_metric] = (d[body.p_metric] || 0) + 1; return json(200, d[body.p_metric]);
      }
      quota[body.p_key] = (quota[body.p_key] || 0) + 1; return json(200, quota[body.p_key]);
    }
    if (p === '/daily_stats' && method === 'GET') {
      const from = (q.get('day') || '').replace('gte.', ''); const rows = [];
      Object.keys(stats).sort().forEach((day) => { if (day >= from) Object.keys(stats[day]).forEach((metric) => rows.push({ day, metric, count: stats[day][metric] })); });
      return json(200, rows);
    }
    m = /^\/([a-z_]+)$/.exec(p);
    if (!m || !tables[m[1]]) return json(404, { message: 'no such table' });
    const rows = tables[m[1]];
    if (method === 'POST') {
      if (q.get('on_conflict') !== 'id') return json(400, { message: 'on_conflict required' });
      const prev = rows.find((r) => r.id === body.id);
      if (prev) Object.assign(prev, body); else rows.push(Object.assign({ created_at: new Date().toISOString() }, body));
      return json(201);
    }
    if (method === 'GET') {
      let out = rows.slice();
      const idq = q.get('id'); if (idq) out = out.filter((r) => 'eq.' + r.id === idq);
      for (const [k, v] of q.entries()) { const f = /^data->>(\w+)$/.exec(k); if (f) out = out.filter((r) => 'eq.' + r.data[f[1]] === v); }
      const total = out.length; out = out.slice(0, parseInt(q.get('limit') || '1000', 10));
      const sel = (q.get('select') || '*').split(',');
      const proj = out.map((r) => { const o = {}; sel.forEach((c) => { if (c === '*') Object.assign(o, r); else if (c in r) o[c] = r[c]; }); return o; });
      const h = {}; if (/count=exact/.test(headers.prefer || '')) h['content-range'] = (out.length ? '0-' + (out.length - 1) : '*') + '/' + total;
      return json(200, proj, h);
    }
    return json(405, {});
  }
  const lc = (h) => { const o = {}; Object.keys(h || {}).forEach((k) => { o[k.toLowerCase()] = h[k]; }); return o; };
  const fetchImpl = async (url, opts) => {
    const r = handle((opts && opts.method) || 'GET', String(url), lc(opts && opts.headers), opts && opts.body);
    return new Response(r.body || null, { status: r.status, headers: r.headers });
  };
  function listen() {
    const srv = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const r = handle(req.method, req.url, lc(req.headers), b); res.writeHead(r.status, r.headers); res.end(r.body); }); });
    return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, url: 'http://127.0.0.1:' + srv.address().port })));
  }
  return { fetch: fetchImpl, tables, quota, stats, requests, listen, failNext: (n) => { failNext = n; }, setDown: (v) => { down = v; } };
}
module.exports = { createPostgrestMock };
