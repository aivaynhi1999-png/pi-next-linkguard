'use strict';
/* Persistent storage adapter for Chợ Pi + LinkGuard reports. Zero dependencies (plain fetch).
 *  - Supabase backend (PostgREST): enabled only when BOTH SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set. Server-side only;
 *    the key is never logged, never put into an error message and never sent to the browser.
 *  - File backend (default): the previous tiny JSON file (atomic write) so local dev and tests need no database.
 * Both expose the same async interface:
 *   get(coll, id) -> data|null          put(coll, id, data)            list(coll, {limit}) -> [{id, data}]
 *   count(coll, {field, eq}?) -> number incrQuota(key) -> new count (atomic per day)
 *   incrStat(day, metric) -> new count  stats(fromDay) -> [{day, metric, count}]
 * Collections (-> Supabase tables): sellers cho_sellers, listings cho_listings, orders cho_orders, domains lg_domains,
 *   payments lg_payments. Quota/stat counters live in daily_quota / daily_stats (see db/supabase_schema.sql).
 */
const fs = require('node:fs');
const path = require('node:path');

const TABLES = { sellers: 'cho_sellers', listings: 'cho_listings', orders: 'cho_orders', domains: 'lg_domains', payments: 'lg_payments' };
const FIELD_RX = /^[A-Za-z_]{1,32}$/;
const DAY_RX = /^\d{4}-\d{2}-\d{2}$/;
const METRIC_RX = /^[a-z_]{1,40}$/;
const storageErr = (what, status) => Object.assign(new Error('storage ' + what + (status ? ' (' + status + ')' : '')), { status: 502, storage: true });
function table(coll) { const t = TABLES[coll]; if (!t) throw new Error('unknown collection'); return t; }

/* ---------------- Supabase (PostgREST over fetch) ---------------- */
function createSupabaseStore({ url, key, fetchImpl, timeoutMs }) {
  const base = String(url).replace(/\/+$/, '') + '/rest/v1';
  const doFetch = fetchImpl || fetch;
  // Legacy service_role keys are JWTs and are also sent as Bearer; new-style secret keys (not JWTs) go in "apikey" only.
  const headers = (extra) => Object.assign({ apikey: key, 'Content-Type': 'application/json' }, /^eyJ/.test(key) ? { Authorization: 'Bearer ' + key } : {}, extra || {});
  async function call(method, p, { body, prefer } = {}) {
    let res;
    try {
      res = await doFetch(base + p, { method, headers: headers(prefer ? { Prefer: prefer } : {}), body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs || 8000) });
    } catch (e) { throw storageErr('unreachable'); }   // never include e.message/url details: they could echo request internals
    if (!res.ok) throw storageErr('request failed', res.status);
    const text = await res.text();
    let json = null; if (text) { try { json = JSON.parse(text); } catch (e) { throw storageErr('bad response'); } }
    return { json, headers: res.headers };
  }
  const eq = (v) => 'eq.' + encodeURIComponent(String(v));
  return {
    backend: 'supabase',
    async get(coll, id) {
      const r = await call('GET', '/' + table(coll) + '?select=data&id=' + eq(id) + '&limit=1');
      return r.json && r.json[0] ? r.json[0].data : null;
    },
    async put(coll, id, data) {
      await call('POST', '/' + table(coll) + '?on_conflict=id', { body: { id: String(id), data, updated_at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates,return=minimal' });
    },
    async list(coll, o) {
      const limit = Math.min(Math.max(parseInt(o && o.limit, 10) || 1000, 1), 1000);
      const r = await call('GET', '/' + table(coll) + '?select=id,data&order=created_at.asc&limit=' + limit);
      return Array.isArray(r.json) ? r.json : [];
    },
    async count(coll, f) {
      let q = '?select=id&limit=1';
      if (f) { if (!FIELD_RX.test(f.field)) throw new Error('bad field'); q += '&data->>' + f.field + '=' + eq(f.eq); }
      const r = await call('GET', '/' + table(coll) + q, { prefer: 'count=exact' });
      const m = /\/(\d+)$/.exec((r.headers && r.headers.get && r.headers.get('content-range')) || '');
      return m ? parseInt(m[1], 10) : 0;
    },
    async incrQuota(k) { const r = await call('POST', '/rpc/increment_quota', { body: { p_key: String(k) } }); return Number(r.json); },
    async incrStat(day, metric) {
      if (!DAY_RX.test(day) || !METRIC_RX.test(metric)) throw new Error('bad stat');
      const r = await call('POST', '/rpc/increment_stat', { body: { p_day: day, p_metric: metric } }); return Number(r.json);
    },
    async stats(fromDay) {
      if (!DAY_RX.test(fromDay)) throw new Error('bad day');
      const r = await call('GET', '/daily_stats?select=day,metric,count&day=gte.' + fromDay + '&order=day.asc&limit=1000');
      return (Array.isArray(r.json) ? r.json : []).map((x) => ({ day: x.day, metric: x.metric, count: Number(x.count) }));
    }
  };
}

/* ---------------- local file / memory (dev + tests) ---------------- */
function createFileStore({ file }) {
  let DB;
  const fresh = () => ({ collections: {}, quota: {}, stats: {} });
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    DB = raw && raw.collections ? raw : fresh();
  } catch (e) { DB = fresh(); }
  const coll = (c) => { table(c); return DB.collections[c] || (DB.collections[c] = {}); };
  function save() {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const t = file + '.tmp'; fs.writeFileSync(t, JSON.stringify(DB)); fs.renameSync(t, file);
  }
  return {
    backend: 'file',
    async get(c, id) { const v = coll(c)[id]; return v === undefined ? null : JSON.parse(JSON.stringify(v)); },
    async put(c, id, data) { coll(c)[id] = JSON.parse(JSON.stringify(data)); save(); },
    async list(c, o) { const lim = Math.min(Math.max(parseInt(o && o.limit, 10) || 1000, 1), 1000); const m = coll(c); return Object.keys(m).slice(0, lim).map((id) => ({ id, data: JSON.parse(JSON.stringify(m[id])) })); },
    async count(c, f) { const m = coll(c); return Object.keys(m).filter((id) => !f || m[id][f.field] === f.eq).length; },
    async incrQuota(k) { DB.quota[k] = (DB.quota[k] || 0) + 1; save(); return DB.quota[k]; },
    async incrStat(day, metric) {
      if (!DAY_RX.test(day) || !METRIC_RX.test(metric)) throw new Error('bad stat');
      const d = DB.stats[day] || (DB.stats[day] = {}); d[metric] = (d[metric] || 0) + 1; save(); return d[metric];
    },
    async stats(fromDay) {
      const out = []; Object.keys(DB.stats).sort().forEach((day) => { if (day >= fromDay) Object.keys(DB.stats[day]).forEach((metric) => out.push({ day, metric, count: DB.stats[day][metric] })); });
      return out;
    }
  };
}

/* Picks the backend. Supabase only when both env vars are non-empty; otherwise the file store at opts.file. */
function createStore({ env, file, fetchImpl }) {
  const e = env || {};
  const url = (e.SUPABASE_URL || '').trim(), key = (e.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (url && key) {
    if (!/^https:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) throw new Error('SUPABASE_URL must be https');
    return createSupabaseStore({ url, key, fetchImpl });
  }
  return createFileStore({ file });
}

/* Anonymous counters: fire-and-forget, never throws, bounded concurrency so a flood cannot hammer the database. */
function createCounter(store, { maxInflight } = {}) {
  const cap = maxInflight || 20; let inflight = 0; const pend = new Set();
  const day = () => new Date().toISOString().slice(0, 10);
  return {
    count(metric) {
      if (inflight >= cap) return;
      inflight++;
      const p = Promise.resolve().then(() => store.incrStat(day(), metric)).catch(() => {}).then(() => { inflight--; pend.delete(p); });
      pend.add(p);
    },
    idle: () => Promise.all([...pend])
  };
}

/* Obvious automated clients only (no fingerprinting, nothing stored): bots, crawlers, link previewers, uptime/health checks. */
const BOT_RX = /bot|crawl|spider|slurp|preview|monitor|uptime|health|headless|lighthouse|facebookexternalhit|curl\/|wget\/|python-requests|go-http-client|okhttp|libwww|scrapy|httpclient/i;
function isCountableView(req) {
  if (req.method !== 'GET') return false;                       // HEAD (health checks, link checkers) never counts
  const h = req.headers || {};
  if (BOT_RX.test(String(h['user-agent'] || ''))) return false;
  if (h.dnt === '1') return false;                              // honour Do Not Track
  if (/prefetch|prerender/i.test(String(h['purpose'] || h['sec-purpose'] || ''))) return false;
  return true;
}

module.exports = { createStore, createSupabaseStore, createFileStore, createCounter, isCountableView, BOT_RX, TABLES };
