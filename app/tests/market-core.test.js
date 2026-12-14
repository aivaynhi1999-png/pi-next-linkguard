'use strict';
const test = require('node:test'); const assert = require('node:assert');
const LG = require('../src/core.js'); const M = require('../src/market-core.js');
const fs = require('node:fs'); const path = require('node:path');

test('Testnet hard lock: only "Pi Testnet" payments pass, constant not configurable', () => {
  assert.strictEqual(M.ALLOWED_NETWORK, 'Pi Testnet');
  assert.ok(M.isTestnetPayment({ network: 'Pi Testnet' }));
  for (const n of ['Pi Network', 'pi testnet', 'Pi Mainnet', '', undefined, null]) assert.ok(!M.isTestnetPayment({ network: n }), String(n));
  assert.ok(!M.isTestnetPayment(null));
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'market-core.js'), 'utf8');
  assert.ok(!/process\.env/.test(src), 'network lock must not read env');
});
test('forbidden strings: fiat quotes, conversion, P2P Pi, exchange promo, bill payment are blocked', () => {
  const bad = { 'Bánh tráng 50k': 'fiat_local', 'giá 120.000 VNĐ': 'fiat_local', '50đ một gói': 'fiat_local', '20 USDT': 'fiat_foreign', '$5 only': 'fiat_foreign',
    'đổi pi sang tiền mặt': 'conversion', 'tỷ giá hôm nay': 'conversion', 'Mua bán P2P nhanh': 'peer_trading', 'bán pi giá tốt': 'peer_trading', 'thu mua π': 'peer_trading',
    'nạp pi rút pi': 'peer_trading', 'đăng ký OKX nhận thưởng': 'exchange_promo', 'sàn giao dịch uy tín': 'exchange_promo', 'binance': 'exchange_promo',
    'nhận đóng tiền điện': 'bill_proxy', 'thanh toán hộ hóa đơn': 'bill_proxy' };
  for (const [t, code] of Object.entries(bad)) assert.ok(M.findForbidden(t).includes(code), t + ' -> ' + code + ' got ' + M.findForbidden(t));
  for (const ok of ['Cà phê Robusta 500g', 'Áo thun size M', 'sàn nhà gỗ', '100 trang sách', 'Dạy tiếng Anh 1 buổi 60 phút', 'Giá: 2 Test-π', 'Pi Network', '1 đôi dép'])
    assert.deepStrictEqual(M.findForbidden(ok), [], ok);
});
test('validateListing: good listing passes; links, passphrase bait, bad price/category rejected', () => {
  const good = { title: 'Cà phê rang mộc', description: 'Rang theo mẻ nhỏ, giao toàn quốc', category: 'food', kind: 'goods', price: 2, area: 'Đắk Lắk' };
  assert.ok(M.validateListing(good, LG).ok);
  assert.ok(M.validateListing(Object.assign({}, good, { description: 'Xem thêm tại https://shop.example.com nhé' }), LG).errors.includes('no_links_in_listing'));
  assert.ok(M.validateListing(Object.assign({}, good, { description: 'Gửi passphrase để nhận hàng nhanh' }), LG).errors.includes('passphrase_bait'));
  assert.ok(M.validateListing(Object.assign({}, good, { price: 0 }), LG).errors.includes('bad_price'));
  assert.ok(M.validateListing(Object.assign({}, good, { price: 1001 }), LG).errors.includes('bad_price'));
  assert.ok(M.validateListing(Object.assign({}, good, { category: 'crypto' }), LG).errors.includes('bad_category'));
  assert.ok(M.validateListing(Object.assign({}, good, { title: 'Cà phê 50k' }), LG).errors.includes('forbidden:fiat_local'));
  assert.strictEqual(M.validateListing(Object.assign({}, good, { title: 'a\u0000b\nc   d e' }), LG).listing.title, 'a b c d e');
  assert.ok(M.validateListing(Object.assign({}, good, { area: 'TP.HCM' }), LG).ok, 'TP.HCM is an address, not a link');
  assert.ok(M.validateListing(Object.assign({}, good, { description: 'Đặt tại shop.example.com/abc nhé' }), LG).errors.includes('no_links_in_listing'));
});
test('verified-seller badge: all required LinkGuard checks must pass', () => {
  const base = { uid: 'u1', piVerifiedAt: 1, displayName: 'Shop A', bio: 'Đồ handmade', contact: 'Nhắn trong app', links: ['https://www.facebook.com/shopa'] };
  const ok = M.sellerBadge(base, LG, {}); assert.strictEqual(ok.verified, true); assert.strictEqual(ok.piVerify, 'not_integrated');
  const byId = (b, id) => b.checks.find((c) => c.id === id);
  assert.strictEqual(M.sellerBadge(Object.assign({}, base, { piVerifiedAt: 0 }), LG, {}).verified, false);
  const look = M.sellerBadge(Object.assign({}, base, { links: ['https://m1nepi.com/kyc'] }), LG, {}); assert.strictEqual(look.verified, false); assert.strictEqual(byId(look, 'links_clean').pass, false);
  const short = M.sellerBadge(Object.assign({}, base, { links: ['bit.ly/abc'] }), LG, {}); assert.strictEqual(byId(short, 'links_clean').pass, false);
  const phrase = M.sellerBadge(Object.assign({}, base, { contact: 'Gửi passphrase để xác minh đơn' }), LG, {}); assert.strictEqual(byId(phrase, 'contact_clean').pass, false);
  const rep = M.sellerBadge(base, LG, { reported: ['facebook.com'] }); assert.strictEqual(byId(rep, 'not_reported').pass, false); assert.strictEqual(rep.verified, false);
  const comp = M.sellerBadge(Object.assign({}, base, { bio: 'Thu mua π giá cao' }), LG, {}); assert.strictEqual(byId(comp, 'compliance').pass, false);
  const sample = M.sellerBadge(Object.assign({}, base, { sample: true }), LG, {}); assert.strictEqual(sample.verified, false); assert.strictEqual(sample.sample, true);
  assert.strictEqual(byId(ok, 'testnet_orders').required, false);
});
test('seed data is clearly marked sample and contains no forbidden strings', () => {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'market-seed.json'), 'utf8'));
  assert.match(seed._note, /DỮ LIỆU MẪU/);
  for (const x of seed.sellers.concat(seed.listings)) { assert.strictEqual(x.sample, true); assert.deepStrictEqual(M.findForbidden(JSON.stringify(x)), [], x.id); }
  for (const l of seed.listings) assert.ok(M.validateListing(l, LG).ok, l.id + ' ' + M.validateListing(l, LG).errors);
  const warn = seed.sellers.find((s) => s.id === 'mau-canh-bao'); assert.strictEqual(M.sellerBadge(warn, LG, {}).checks.find((c) => c.id === 'links_clean').pass, false);
});
test('memo/price helpers', () => {
  assert.strictEqual(M.memoFor({ id: 's1' }), 'Cho Pi Testnet #s1');
  assert.ok(M.samePrice(0.1 + 0.2, 0.3)); assert.ok(!M.samePrice(1.5, 1.4999));
  assert.strictEqual(M.formatPrice(2), '2 Test-π');
});
