'use strict';
const test = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createStore, createSupabaseStore, createFileStore, createCounter, isCountableView } = require('../server/store.js');
const { createPostgrestMock } = require('./postgrest-mock.js');

const KEY = 'TEST-SERVICE-ROLE-KEY-not-real';
const JWT_KEY = 'eyJ.TEST.not-a-real-jwt';
const URL_ = 'https://example-project.supabase.co';
const mk = (mock, key) => createSupabaseStore({ url: URL_ + '/', key: key || KEY, fetchImpl: mock.fetch });
const day = () => new Date().toISOString().slice(0, 10);

test('backend selection: Supabase only when BOTH env vars are set, else file store', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'st-')), 'm.json');
  assert.strictEqual(createStore({ env: {}, file: f }).backend, 'file');
  assert.strictEqual(createStore({ env: { SUPABASE_URL: URL_ }, file: f }).backend, 'file');
  assert.strictEqual(createStore({ env: { SUPABASE_SERVICE_ROLE_KEY: KEY }, file: f }).backend, 'file');
  assert.strictEqual(createStore({ env: { SUPABASE_URL: '  ', SUPABASE_SERVICE_ROLE_KEY: KEY }, file: f }).backend, 'file');
  assert.strictEqual(createStore({ env: { SUPABASE_URL: URL_, SUPABASE_SERVICE_ROLE_KEY: KEY }, file: f, fetchImpl: createPostgrestMock(KEY).fetch }).backend, 'supabase');
  assert.throws(() => createStore({ env: { SUPABASE_URL: 'http://evil.example.com', SUPABASE_SERVICE_ROLE_KEY: KEY }, file: f }), /https/);
});

test('supabase adapter CRUD: put (upsert keeps created_at), get, list, count with filter', async () => {
  const mock = createPostgrestMock(KEY), st = mk(mock);
  assert.strictEqual(await st.get('listings', 'l1'), null);
  await st.put('listings', 'l1', { title: 'A', status: 'x' });
  await st.put('listings', 'l2', { title: 'B', status: 'done' });
  const created = mock.tables.cho_listings[0].created_at;
  await st.put('listings', 'l1', { title: 'A2', status: 'done' });
  assert.strictEqual(mock.tables.cho_listings.length, 2, 'upsert, not duplicate');
  assert.strictEqual(mock.tables.cho_listings[0].created_at, created, 'created_at not overwritten');
  assert.deepStrictEqual(await st.get('listings', 'l1'), { title: 'A2', status: 'done' });
  const list = await st.list('listings'); assert.deepStrictEqual(list.map((r) => r.id), ['l1', 'l2']); assert.strictEqual(list[1].data.title, 'B');
  assert.strictEqual(await st.count('listings'), 2);
  assert.strictEqual(await st.count('listings', { field: 'status', eq: 'done' }), 2);
  assert.strictEqual(await st.count('listings', { field: 'status', eq: 'x' }), 0);
  assert.strictEqual(await st.count('sellers'), 0);
  await assert.rejects(() => st.get('nope', 'a'), /unknown collection/);
  await assert.rejects(() => st.count('listings', { field: 'a;drop', eq: 'x' }), /bad field/);
  assert.strictEqual(await st.get('listings', 'a&id=neq.zzz'), null, 'ids are url-encoded (no filter injection)');
});

test('supabase adapter: atomic increments via rpc (stats + quota) and stats read', async () => {
  const mock = createPostgrestMock(KEY), st = mk(mock);
  const d = day();
  const res = await Promise.all([1, 2, 3, 4, 5].map(() => st.incrStat(d, 'cho_view')));
  assert.deepStrictEqual(res.slice().sort(), [1, 2, 3, 4, 5]);
  await st.incrStat(d, 'listing_new');
  assert.deepStrictEqual((await st.stats(d)).sort((a, b) => a.metric.localeCompare(b.metric)), [{ day: d, metric: 'cho_view', count: 5 }, { day: d, metric: 'listing_new', count: 1 }]);
  assert.strictEqual(await st.incrQuota('k1'), 1); assert.strictEqual(await st.incrQuota('k1'), 2);
  assert.ok(mock.requests.some((r) => r.path === '/rpc/increment_stat') && mock.requests.some((r) => r.path === '/rpc/increment_quota'));
  await assert.rejects(() => st.incrStat('2026-1-1', 'cho_view'), /bad stat/); await assert.rejects(() => st.incrStat(d, 'Bad Metric!'), /bad stat/);
});

test('supabase adapter: key handling (apikey always, Bearer only for JWT keys), key never in errors', async () => {
  const mock = createPostgrestMock(JWT_KEY), st = mk(mock, JWT_KEY);
  await st.get('sellers', 'a');
  assert.strictEqual(mock.requests[0].headers.apikey, JWT_KEY); assert.strictEqual(mock.requests[0].headers.authorization, 'Bearer ' + JWT_KEY);
  const mock2 = createPostgrestMock(KEY), st2 = mk(mock2); await st2.get('sellers', 'a');
  assert.strictEqual(mock2.requests[0].headers.apikey, KEY); assert.ok(!('authorization' in mock2.requests[0].headers));
  const bad = createSupabaseStore({ url: URL_, key: 'wrong-key-xyz', fetchImpl: mock2.fetch });
  await assert.rejects(() => bad.get('sellers', 'a'), (e) => { assert.ok(!e.message.includes('wrong-key-xyz') && !e.message.includes(URL_)); assert.strictEqual(e.storage, true); assert.match(e.message, /401/); return true; });
  const boom = createSupabaseStore({ url: URL_, key: KEY, fetchImpl: async () => { throw new Error('connect ECONNREFUSED with key ' + KEY); } });
  await assert.rejects(() => boom.list('sellers'), (e) => { assert.ok(!e.message.includes(KEY)); assert.strictEqual(e.message, 'storage unreachable'); return true; });
});

test('supabase adapter: server errors surface as storage errors (502), never as data', async () => {
  const mock = createPostgrestMock(KEY), st = mk(mock);
  mock.failNext(1); await assert.rejects(() => st.put('orders', 'o1', { a: 1 }), (e) => e.storage && e.status === 502);
  assert.strictEqual(await st.get('orders', 'o1'), null);
});

test('fallback: file store has the same interface and persists across instances', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'st-')), 'sub', 'm.json');
  const a = createStore({ env: {}, file: f });
  await a.put('sellers', 's1', { name: 'x' }); await a.put('orders', 'o1', { status: 'completed' }); await a.put('orders', 'o2', { status: 'approved' });
  assert.strictEqual(await a.incrQuota('q'), 1); assert.strictEqual(await a.incrQuota('q'), 2);
  await a.incrStat(day(), 'cho_view');
  const b = createFileStore({ file: f });   // fresh instance reads the file
  assert.deepStrictEqual(await b.get('sellers', 's1'), { name: 'x' });
  assert.strictEqual(await b.count('orders'), 2); assert.strictEqual(await b.count('orders', { field: 'status', eq: 'completed' }), 1);
  assert.deepStrictEqual(await b.stats('2000-01-01'), [{ day: day(), metric: 'cho_view', count: 1 }]);
  assert.strictEqual(await b.get('sellers', 'zz'), null);
  assert.ok(!fs.readFileSync(f, 'utf8').includes('SUPABASE'));
  const mem = createFileStore({ file: null }); await mem.put('listings', 'a', { t: 1 }); assert.strictEqual((await mem.list('listings')).length, 1);   // memory-only mode
});

test('counter: fire-and-forget, swallows failures, bounded concurrency', async () => {
  const mock = createPostgrestMock(KEY), st = mk(mock);
  const c = createCounter(st); c.count('cho_view'); c.count('cho_view'); await c.idle();
  assert.strictEqual(mock.stats[day()].cho_view, 2);
  mock.setDown(true); assert.doesNotThrow(() => c.count('cho_view')); await c.idle();   // failure swallowed
  let started = 0; const slow = { incrStat: () => { started++; return new Promise(() => {}); } };
  const c2 = createCounter(slow, { maxInflight: 3 }); for (let i = 0; i < 10; i++) c2.count('cho_view'); await new Promise((r) => setImmediate(r));
  assert.strictEqual(started, 3, 'inflight cap protects the database from floods');
  const c3 = createCounter({ incrStat: () => { throw new Error('sync boom'); } }); assert.doesNotThrow(() => c3.count('cho_view')); await c3.idle();
});

test('bot filtering: HEAD, bots/crawlers/spiders, health checks, previews, DNT and prefetch are not counted', () => {
  const req = (method, ua, extra) => ({ method, headers: Object.assign(ua === undefined ? {} : { 'user-agent': ua }, extra || {}) });
  const human = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36 PiBrowser/1.0';
  assert.strictEqual(isCountableView(req('GET', human)), true);
  assert.strictEqual(isCountableView(req('GET', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1')), true);
  assert.strictEqual(isCountableView(req('HEAD', human)), false);
  for (const ua of ['Googlebot/2.1 (+http://www.google.com/bot.html)', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'SomeCrawler/1.0', 'Baiduspider/2.0', 'Slackbot-LinkExpanding 1.0', 'facebookexternalhit/1.1',
    'Render/1.0 health-check', 'UptimeRobot/2.0', 'curl/8.5.0', 'Wget/1.21', 'python-requests/2.31', 'Go-http-client/1.1', 'HeadlessChrome/120', 'Lighthouse', 'Twitterbot/1.0', 'Pingdom.com_bot_version_1.4_(http://www.pingdom.com/)'])
    assert.strictEqual(isCountableView(req('GET', ua)), false, ua);
  assert.strictEqual(isCountableView(req('GET', human, { dnt: '1' })), false);
  assert.strictEqual(isCountableView(req('GET', human, { purpose: 'prefetch' })), false);
  assert.strictEqual(isCountableView(req('POST', human)), false);
});
