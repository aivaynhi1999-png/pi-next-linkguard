'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { domainToASCII } = require('node:url');
const C = require('../src/core.js');

test('official domains and subdomains are safe over https', () => {
  for (const u of ['https://minepi.com/blog/', 'minepi.com', 'https://wallet.pinet.com', 'datalab.pinet.com', 'https://developers.minepi.com/agents.md',
    'https://github.com/pi-apps/pi-platform-docs', 'https://pi-apps.github.io/pi-sdk-docs/', 'MINEPI.COM'])
    assert.strictEqual(C.checkLink(u).level, 'safe', u);
});
test('official domain over http is only caution', () => { assert.strictEqual(C.checkLink('http://wallet.pinet.com').level, 'caution'); });
test('typosquats / digit swaps / combo-squats are danger', () => {
  for (const u of ['m1nepi.com', 'minepl.com', 'mlnepi.com', 'rninepi.com', 'pinnet.com', 'p1net.com', 'minepi-wallet.top', 'pinetverify.com',
    'https://minepi-kyc.xyz/login', 'minepi.com.verify-now.xyz', 'pinet.secure-login.top/wallet', 'wallet-pinet.com'])
    assert.strictEqual(C.checkLink(u).level, 'danger', u + ' -> ' + JSON.stringify(C.checkLink(u)));
});
test('unicode/punycode homoglyphs of official domains are danger', () => {
  const a = domainToASCII('minеpi.com'); const b = domainToASCII('wallet.pinеt.com');
  assert.ok(a.startsWith('xn--'));
  assert.strictEqual(C.checkLink(a).level, 'danger'); assert.strictEqual(C.checkLink('https://' + b + '/').level, 'danger');
  assert.strictEqual(C.toUnicodeHost(a), 'minеpi.com');
});
test('punycode decoder matches RFC 3492 sample', () => { assert.strictEqual(C.toUnicodeHost('xn--bcher-kva.example'), 'bücher.example'); });
test('userinfo trick is danger even if official name appears first', () => {
  const r = C.checkLink('https://minepi.com@evil.example/'); assert.strictEqual(r.level, 'danger'); assert.strictEqual(r.host, 'evil.example');
});
test('script/data schemes are danger', () => { assert.strictEqual(C.checkLink('javascript:alert(1)').level, 'danger'); assert.strictEqual(C.checkLink('data:text/html,hi').level, 'danger'); });
test('shorteners, raw IPs, risky TLDs, free hosting and odd ports are caution', () => {
  for (const u of ['bit.ly/x', 'http://192.168.1.10/', 'example.xyz', 'my-site.web.app', 'https://example.com:8443/', 'forms.gle/abc'])
    assert.strictEqual(C.checkLink(u).level, 'caution', u);
});
test('unrelated normal domains are unknown (never "safe")', () => {
  for (const u of ['google.com', 'https://github.com/someone/pi-apps', 'vnexpress.net', 'example.com.vn']) assert.strictEqual(C.checkLink(u).level, 'unknown', u);
});
test('defanged links are re-fanged', () => { assert.strictEqual(C.checkLink('hxxps://minepi-kyc[.]xyz').level, 'danger'); });
test('registrable domain handles multi-label suffixes', () => {
  assert.strictEqual(C.registrable('a.b.example.com.vn'), 'example.com.vn'); assert.strictEqual(C.registrable('wallet.pinet.com'), 'pinet.com');
});
test('levenshtein basics', () => { assert.strictEqual(C.levenshtein('kitten', 'sitting'), 3); assert.strictEqual(C.levenshtein('', 'abc'), 3); assert.strictEqual(C.levenshtein('abc', 'abc'), 0); });
test('extractLinks finds links in prose and strips trailing punctuation', () => {
  assert.deepStrictEqual(C.extractLinks('Go to https://minepi.com/blog/. Or wallet.pinet.com, or v1.2.3'), ['https://minepi.com/blog/', 'wallet.pinet.com']);
});
test('classic VN-style phishing message is danger with explanations', () => {
  const r = C.checkMessage('KHẨN: tài khoản sẽ bị khóa. Xác minh KYC ngay tại https://minepi-kyc.top và nhập 24 từ passphrase');
  assert.strictEqual(r.level, 'danger');
  for (const code of ['mentions_passphrase', 'passphrase_plus_unofficial_link', 'kyc_migration_bait']) assert.ok(r.reasons.includes(code), code);
});
test('free-mail sender asking to re-verify is flagged', () => {
  const r = C.checkMessage('From pi-network-support@zohomail.com: urgent, verify now to unlock your Pi');
  assert.notStrictEqual(r.level, 'safe'); assert.ok(r.links.some((l) => l.reasons.includes('free_hosting')));
});
test('a pasted 24-word phrase triggers danger', () => {
  const words = 'abandon ability able about above absent absorb abstract absurd abuse access accident account accuse achieve acid acoustic acquire across act action actor actress actual'.split(' ');
  assert.strictEqual(words.length, 24);
  const r = C.checkMessage(words.join(' ')); assert.strictEqual(r.level, 'danger'); assert.ok(r.reasons.includes('contains_phrase_like_words'));
});
test('normal sentences are not mistaken for a phrase', () => {
  assert.strictEqual(C.looksLikePhrase('Hello friend, the meetup is on Sunday at the cafe near the market. See you there!'), false);
});
test('message with only official links is safe', () => {
  const r = C.checkMessage('Read the official safety post: https://minepi.com/blog/pi-wallet-safety/'); assert.strictEqual(r.level, 'safe');
});
test('empty message has no signals', () => { const r = C.checkMessage(''); assert.strictEqual(r.level, 'safe'); assert.deepStrictEqual(r.reasons, ['no_signals']); });
test('quiz rotates daily and every question is bilingual with a valid answer', () => {
  const ids = new Set(); for (let d = 0; d < C.QUIZ.length; d++) ids.add(C.quizOfDay(d * 86400000).id);
  assert.strictEqual(ids.size, C.QUIZ.length);
  for (const q of C.QUIZ) { for (const l of ['en', 'vi']) { assert.ok(q[l].q); assert.strictEqual(q[l].a.length, 3); } assert.ok(q.answer >= 0 && q.answer < 3); }
});
test('streak: consecutive correct days increment, gap resets, wrong resets, same day is idempotent', () => {
  const D = 86400000; let s = C.updateStreak({}, 10 * D, true); assert.strictEqual(s.streak, 1);
  s = C.updateStreak(s, 11 * D, true); assert.strictEqual(s.streak, 2); assert.strictEqual(s.best, 2);
  const again = C.updateStreak(s, 11 * D + 5, true); assert.strictEqual(again.already, true); assert.strictEqual(again.streak, 2);
  s = C.updateStreak(s, 13 * D, true); assert.strictEqual(s.streak, 1); assert.strictEqual(s.best, 2);
  s = C.updateStreak(s, 14 * D, false); assert.strictEqual(s.streak, 0); assert.strictEqual(s.best, 2);
});
test('garbage input never throws', () => {
  for (const x of [null, undefined, 42, {}, '   ', '::::', 'http://', '@@@', 'a'.repeat(6000)]) { C.checkLink(x); C.checkMessage(x); }
});
