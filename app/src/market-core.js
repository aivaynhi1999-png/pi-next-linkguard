'use strict';
/* Chợ Pi (Testnet) - pure rules shared by browser + server. No DOM, no network.
 * - Testnet hard lock: only payments whose PaymentDTO.network === "Pi Testnet" may ever be approved/completed.
 * - Compliance guard: listings/profiles may not contain currency conversion, P2P Pi trading, fiat quotes or exchange promotion.
 * - "Người bán đã xác minh" badge built on the LinkGuard anti-scam layer (LinkGuardCore).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChoPiCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var ALLOWED_NETWORK = 'Pi Testnet';            // NOT configurable on purpose. Mainnet ("Pi Network") is always refused.
  var MEMO_PREFIX = 'Cho Pi Testnet #';
  var PRICE_MIN = 0.01, PRICE_MAX = 1000;
  var CATEGORIES = [
    { id: 'food', vi: 'Đặc sản & đồ ăn', en: 'Food & local specialties' },
    { id: 'fashion', vi: 'Thời trang & handmade', en: 'Fashion & handmade' },
    { id: 'home', vi: 'Gia dụng', en: 'Home goods' },
    { id: 'design', vi: 'Thiết kế & nội dung', en: 'Design & content' },
    { id: 'repair', vi: 'Sửa chữa & kỹ thuật', en: 'Repair & tech' },
    { id: 'learn', vi: 'Dạy học & kèm cặp', en: 'Lessons & tutoring' }
  ];

  /* Forbidden content (VN legal guardrails + Pi listing rules). Each rule: code + regex.
   * Product decision: NO currency conversion, NO P2P Pi trading/matching, NO fiat price quotes, NO exchange links/promotion,
   * NO bill-payment-on-behalf with Pi. Applied to every user-supplied text and to our own UI sources (tests). */
  var NB = '(?![\\p{L}\\p{N}])', PB = '(?<![\\p{L}\\p{N}])';
  function R(src) { return new RegExp(src.replace(/<NB>/g, NB).replace(/<PB>/g, PB), 'iu'); }
  var FORBIDDEN = [
    { code: 'fiat_local', rx: R('<PB>vn[dđ]<NB>|₫|\\d\\s*(k|nghìn|ngàn|triệu|tr|đ|đồng)<NB>') },
    { code: 'fiat_foreign', rx: R('<PB>(usd[tc]?|đô\\s*la|dollars?)<NB>|\\$\\s*\\d|\\d\\s*\\$') },
    { code: 'conversion', rx: R('<PB>(đổi|quy\\s+đổi)\\s+(pi|π)<NB>|<PB>(pi|π)\\s+(sang|ra)\\s+(tiền|vn|usd)|tỷ\\s*giá|exchange\\s+rate|<PB>(pi|π)\\s+price|<PB>giá\\s+(pi|π)<NB>') },
    { code: 'peer_trading', rx: R('<PB>p2p<NB>|<PB>(mua|bán|thu\\s+mua|gom|buy|sell)\\s+(pi|π)<NB>|<PB>otc<NB>|<PB>(nạp|rút)\\s+(pi|π)<NB>|cash\\s*out') },
    { code: 'exchange_promo', rx: R('<PB>(okx|binance|bybit|bitget|mexc|kucoin|huobi|htx|gate\\.io|coinbase|kraken)<NB>|<PB>sàn\\s+(giao\\s+dịch|crypto|tiền\\s+(ảo|số|mã\\s+hóa))<NB>|exchange\\s+listing') },
    { code: 'bill_proxy', rx: R('thanh\\s+toán\\s+hộ|<PB>trả\\s+hộ<NB>|(hóa\\s+đơn|tiền)\\s+(điện|nước)<NB>|nạp\\s+(thẻ|tiền)\\s+điện\\s+thoại') }
  ];
  function findForbidden(text) {
    var t = String(text == null ? '' : text).normalize('NFC'), out = [];
    for (var i = 0; i < FORBIDDEN.length; i++) if (FORBIDDEN[i].rx.test(t)) out.push(FORBIDDEN[i].code);
    return out;
  }

  function isTestnetPayment(p) { return !!p && typeof p === 'object' && p.network === ALLOWED_NETWORK; }
  function memoFor(listing) { return MEMO_PREFIX + listing.id; }
  function roundPi(n) { return Math.round(Number(n) * 1e7) / 1e7; }
  function samePrice(a, b) { return Math.abs(roundPi(a) - roundPi(b)) < 1e-7; }
  function formatPrice(n) { var v = roundPi(n); return (v % 1 === 0 ? String(v) : String(v)) + ' Test-π'; }

  function clean(s, max) { return String(s == null ? '' : s).normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }

  /* Links in free text. Bare all-caps abbreviations common in Vietnamese addresses ("TP.HCM", "Q.BT") are not links. */
  function realLinks(LG, text) {
    return LG.extractLinks(text).filter(function (l) {
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(l) || l.indexOf('/') !== -1) return true;
      var tld = l.split('.').pop();
      return tld !== tld.toUpperCase();
    });
  }

  /* Validate a listing from a seller. Links are not allowed in listings (Pi rule: no external redirects; also anti-phishing). */
  function validateListing(input, LG) {
    var b = input || {}, errors = [];
    var l = { title: clean(b.title, 80), description: clean(b.description, 600), category: clean(b.category, 20), kind: b.kind === 'service' ? 'service' : 'goods',
      price: roundPi(b.price), area: clean(b.area, 60) };
    if (l.title.length < 4) errors.push('title_too_short');
    if (l.description.length < 10) errors.push('description_too_short');
    if (!CATEGORIES.some(function (c) { return c.id === l.category; })) errors.push('bad_category');
    if (!(l.price >= PRICE_MIN && l.price <= PRICE_MAX)) errors.push('bad_price');
    var text = l.title + ' \n ' + l.description + ' \n ' + l.area;
    findForbidden(text).forEach(function (c) { errors.push('forbidden:' + c); });
    if (LG && realLinks(LG, text).length) errors.push('no_links_in_listing');
    if (LG) { var m = LG.checkMessage(text); if (m.reasons.indexOf('mentions_passphrase') !== -1 || m.reasons.indexOf('contains_phrase_like_words') !== -1) errors.push('passphrase_bait'); }
    return { ok: errors.length === 0, errors: errors, listing: l };
  }

  function validateSeller(input) {
    var b = input || {}, errors = [];
    var links = Array.isArray(b.links) ? b.links.slice(0, 3).map(function (x) { return clean(x, 200); }).filter(Boolean) : [];
    var s = { displayName: clean(b.displayName, 40), area: clean(b.area, 60), bio: clean(b.bio, 300), contact: clean(b.contact, 120), links: links };
    if (s.displayName.length < 2) errors.push('name_too_short');
    findForbidden([s.displayName, s.area, s.bio, s.contact].concat(links).join(' \n ')).forEach(function (c) { errors.push('forbidden:' + c); });
    return { ok: errors.length === 0, errors: errors, seller: s };
  }

  /* Verified-seller badge. All required checks must pass. Recomputed on every read, so a new community report revokes it.
   * opts.reported: array of registrable domains the LinkGuard community has reported (>= threshold). */
  function sellerBadge(seller, LG, opts) {
    var o = opts || {}, reported = o.reported || [], checks = [];
    var s = seller || {};
    checks.push({ id: 'pi_auth', pass: !!(s.uid && s.piVerifiedAt), required: true });
    var linkVerdicts = (s.links || []).map(function (l) { return LG.checkLink(l); });
    var badLinks = linkVerdicts.filter(function (v) { return v.level === 'caution' || v.level === 'danger'; });
    checks.push({ id: 'links_clean', pass: badLinks.length === 0, required: true, detail: badLinks.map(function (v) { return v.host + ':' + v.reasons.join(','); }) });
    var contactText = [s.contact || '', s.bio || ''].join(' \n ');
    var msg = LG.checkMessage(contactText);
    var contactBad = msg.level === 'danger' || msg.level === 'caution' || msg.reasons.indexOf('mentions_passphrase') !== -1;
    checks.push({ id: 'contact_clean', pass: !contactBad, required: true, detail: contactBad ? msg.reasons : [] });
    var hits = linkVerdicts.concat(msg.links || []).map(function (v) { return v.host ? LG.registrable(v.host) : ''; }).filter(function (d) { return d && reported.indexOf(d) !== -1; });
    checks.push({ id: 'not_reported', pass: hits.length === 0, required: true, detail: hits });
    var forb = findForbidden([s.displayName, s.area, s.bio, s.contact].concat(s.links || []).join(' \n '));
    checks.push({ id: 'compliance', pass: forb.length === 0, required: true, detail: forb });
    checks.push({ id: 'testnet_orders', pass: (s.completedOrders || 0) > 0, required: false, detail: [String(s.completedOrders || 0)] });
    var verified = checks.every(function (c) { return !c.required || c.pass; });
    return { verified: verified && !s.sample, sample: !!s.sample, checks: checks, piVerify: 'not_integrated' };
  }

  return { ALLOWED_NETWORK: ALLOWED_NETWORK, MEMO_PREFIX: MEMO_PREFIX, PRICE_MIN: PRICE_MIN, PRICE_MAX: PRICE_MAX, CATEGORIES: CATEGORIES, FORBIDDEN: FORBIDDEN,
    findForbidden: findForbidden, isTestnetPayment: isTestnetPayment, memoFor: memoFor, samePrice: samePrice, roundPi: roundPi, formatPrice: formatPrice,
    validateListing: validateListing, realLinks: realLinks, validateSeller: validateSeller, sellerBadge: sellerBadge };
});
