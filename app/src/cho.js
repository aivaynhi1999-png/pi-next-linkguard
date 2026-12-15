'use strict';
/* Chợ Pi (Testnet) UI. Depends on window.LinkGuardCore + window.ChoPiCore; window.Pi present inside Pi Browser.
 * All user content is rendered with textContent only (never parsed as HTML). External links of sellers are shown as text, never as clickable redirects. */
(function () {
  var M = window.ChoPiCore;
  var I18N = {
    vi: { share: 'Sao chép link tin thử', copied: 'Đã chép link', title: 'Chợ Pi', tagline: 'Sandbox thử luồng Pi SDK. Không giao dịch hàng hóa/dịch vụ thật', testnet: 'TESTNET - chỉ dùng Test-π để thử nghiệm, không có giá trị tiền tệ.',
      signin: 'Đăng nhập bằng Pi', sellNav: 'Đăng tin thử', choTerms: 'Điều khoản Sandbox Chợ Pi', lgLink: 'Kiểm tra link với LinkGuard', privacy: 'Quyền riêng tư', terms: 'Điều khoản',
      disclaimer: 'Công cụ cộng đồng độc lập, không liên kết với Pi Core Team. Sandbox thử luồng Pi SDK trên Testnet: không nhận Pi thật, không giao dịch hàng hóa/dịch vụ thật, không có chức năng quy đổi tiền tệ.',
      search: 'Tìm tin thử, khu vực', all: 'Tất cả', empty: 'Chưa có tin phù hợp.', sample: 'MẪU', verified: 'Đã xác minh', notVerified: 'Chưa xác minh',
      sampleNote: 'Tin gắn nhãn MẪU là dữ liệu mẫu để minh họa, không phải người bán thật.', goods: 'Loại thử A', service: 'Loại thử B', area: 'Khu vực', seller: 'Người đăng tin thử',
      buy: 'Chạy thử luồng thanh toán (Test-π)', buyNote: 'Luồng thanh toán Testnet qua Pi SDK để thử nghiệm. Không có giao dịch thật, không giao hàng/dịch vụ thật, Test-π không có giá trị.',
      safety: 'An toàn: chỉ thanh toán trong ứng dụng, không bao giờ gửi cụm mật khẩu ví, không chuyển Pi ra ngoài theo lời nhắn riêng.',
      paid: 'Đã hoàn tất thanh toán Testnet. Mã giao dịch: ', cancelled: 'Đã hủy thanh toán.', needPi: 'Mở trong Pi Browser để đăng nhập và thanh toán.',
      signedAs: 'Đã đăng nhập: ', err: 'Có lỗi: ', back: '← Chợ', sold: 'lượt thử',
      badgeTitle: 'Huy hiệu "Hồ sơ thử đã xác minh"', badgeHow: 'Xét tự động bằng lớp chống lừa đảo LinkGuard; tự thu hồi khi cộng đồng báo cáo tên miền của người bán.',
      c_pi_auth: 'Đăng nhập Pi, xác thực phía máy chủ (/v2/me)', c_links_clean: 'Link của người bán không nhái tên miền chính thức, không link rút gọn/đáng ngờ',
      c_contact_clean: 'Thông tin liên hệ không có dấu hiệu lừa đảo, không đòi cụm mật khẩu', c_not_reported: 'Không nằm trong danh sách tên miền cộng đồng báo cáo',
      c_compliance: 'Không quy đổi tiền tệ, không giao dịch ngang hàng ngoài ứng dụng, không quảng bá sàn', c_testnet_orders: 'Đã hoàn tất đơn Testnet (không bắt buộc)',
      contact: 'Liên hệ', links: 'Trang của người bán (chỉ hiển thị, không mở)', listings: 'Tin đang đăng',
      sellTitle: 'Đăng tin thử (Sandbox Testnet)', signFirst: 'Hãy đăng nhập bằng Pi để tạo hồ sơ thử.', profile: '1. Hồ sơ thử', ack: 'Tôi hiểu đây là tin thử, không giao dịch thật', needAck: 'Bạn cần xác nhận: Tôi hiểu đây là tin thử, không giao dịch thật.', newListing: '2. Đăng tin mới',
      f_name: 'Tên hồ sơ thử', f_area: 'Khu vực', f_bio: 'Giới thiệu ngắn', f_contact: 'Cách liên hệ (trong ứng dụng)', f_links: 'Trang của bạn (mỗi dòng 1 link, tối đa 3)',
      f_title: 'Tiêu đề tin thử', f_desc: 'Mô tả (không chèn link)', f_cat: 'Danh mục', f_kind: 'Loại', f_price: 'Số Test-π thử', saveProfile: 'Lưu hồ sơ', post: 'Đăng tin thử',
      saved: 'Đã lưu hồ sơ.', posted: 'Đã đăng tin.', rules: 'Chỉ ghi giá bằng Test-π, không quy đổi, không giao dịch ngang hàng ngoài ứng dụng, không chèn link sàn hoặc link ngoài.',
      e: { title_too_short: 'Tên quá ngắn.', description_too_short: 'Mô tả quá ngắn.', bad_category: 'Chọn danh mục.', bad_price: 'Giá từ 0,01 đến 1000 Test-π.',
        no_links_in_listing: 'Không chèn link vào tin đăng.', passphrase_bait: 'Nội dung nhắc tới cụm mật khẩu - bị chặn.', name_too_short: 'Tên hồ sơ quá ngắn.', ack_required: 'Bạn cần xác nhận: Tôi hiểu đây là tin thử, không giao dịch thật.',
        'forbidden:fiat_local': 'Chỉ ghi giá bằng Test-π.', 'forbidden:fiat_foreign': 'Chỉ ghi giá bằng Test-π.', 'forbidden:conversion': 'Không có chức năng quy đổi tiền tệ.',
        'forbidden:peer_trading': 'Không giao dịch ngang hàng ngoài ứng dụng.', 'forbidden:exchange_promo': 'Không nhắc/quảng bá sàn.', 'forbidden:bill_proxy': 'Không nhận dịch vụ đóng hóa đơn hộ.' } },
    en: { share: 'Copy test listing link', copied: 'Link copied', title: 'Chợ Pi', tagline: 'Pi SDK flow sandbox. No real goods/services are traded.', testnet: 'TESTNET - Test-π only, for testing; it has no monetary value.',
      signin: 'Sign in with Pi', sellNav: 'Post test listing', choTerms: 'Chợ Pi Sandbox terms', lgLink: 'Check links with LinkGuard', privacy: 'Privacy', terms: 'Terms',
      disclaimer: 'Independent community tool, not affiliated with the Pi Core Team. Pi SDK flow sandbox on Testnet: no real Pi, no real goods/services are traded, no currency conversion features.',
      search: 'Search test listings, area', all: 'All', empty: 'No matching listings.', sample: 'SAMPLE', verified: 'Verified', notVerified: 'Not verified',
      sampleNote: 'Listings tagged SAMPLE are demo data, not real sellers.', goods: 'Test type A', service: 'Test type B', area: 'Area', seller: 'Posted by (test)',
      buy: 'Run test payment flow (Test-π)', buyNote: 'Testnet payment flow via the Pi SDK, for testing only. No real transaction, no real goods/services delivered, Test-π has no value.',
      safety: 'Safety: pay only inside the app, never share your wallet passphrase, never send Pi outside the app because of a private message.',
      paid: 'Testnet payment completed. Transaction: ', cancelled: 'Payment cancelled.', needPi: 'Open in Pi Browser to sign in and pay.',
      signedAs: 'Signed in as ', err: 'Something went wrong: ', back: '← Market', sold: 'test runs',
      badgeTitle: '"Verified test profile" badge', badgeHow: 'Computed automatically by the LinkGuard anti-scam layer; revoked when the community reports a seller domain.',
      c_pi_auth: 'Pi sign-in verified server-side (/v2/me)', c_links_clean: 'Seller links do not imitate official domains; no short/suspicious links',
      c_contact_clean: 'Contact info shows no scam signals and never asks for a passphrase', c_not_reported: 'Not on the community-reported domain list',
      c_compliance: 'No currency conversion, no off-app peer-to-peer deals, no exchange promotion', c_testnet_orders: 'Completed Testnet orders (optional)',
      contact: 'Contact', links: 'Seller pages (shown as text, not opened)', listings: 'Listings',
      sellTitle: 'Post test listing (Sandbox Testnet)', signFirst: 'Sign in with Pi to create a test profile.', profile: '1. Test profile', ack: 'I understand this is a test listing, no real transaction', needAck: 'Please confirm: I understand this is a test listing, no real transaction.', newListing: '2. New listing',
      f_name: 'Test profile name', f_area: 'Area', f_bio: 'Short intro', f_contact: 'How to reach you (in-app)', f_links: 'Your pages (one link per line, max 3)',
      f_title: 'Test listing title', f_desc: 'Description (no links)', f_cat: 'Category', f_kind: 'Type', f_price: 'Test-π amount', saveProfile: 'Save profile', post: 'Post test listing',
      saved: 'Profile saved.', posted: 'Listing posted.', rules: 'Prices in Test-π only, no conversion, no off-app peer-to-peer deals, no exchange or external links.',
      e: { title_too_short: 'Title too short.', description_too_short: 'Description too short.', bad_category: 'Pick a category.', bad_price: 'Price 0.01-1000 Test-π.',
        no_links_in_listing: 'No links in listings.', passphrase_bait: 'Mentions a passphrase - blocked.', name_too_short: 'Profile name too short.', ack_required: 'Please confirm: I understand this is a test listing, no real transaction.',
        'forbidden:fiat_local': 'Prices in Test-π only.', 'forbidden:fiat_foreign': 'Prices in Test-π only.', 'forbidden:conversion': 'No currency conversion.',
        'forbidden:peer_trading': 'No off-app peer-to-peer deals.', 'forbidden:exchange_promo': 'No exchange mentions/promotion.', 'forbidden:bill_proxy': 'No bill-paying services.' } }
  };
  var lang = 'vi';
  try { var saved = localStorage.getItem('cho_lang'); if (saved === 'en' || saved === 'vi') lang = saved; } catch (e) {}
  var auth = null, cfg = null, state = { cat: '', q: '' };
  var $ = function (id) { return document.getElementById(id); };
  function T(k) { return I18N[lang][k] != null ? I18N[lang][k] : (I18N.vi[k] != null ? I18N.vi[k] : k); }
  function E(code) { return I18N[lang].e[code] || code; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function catName(id) { var c = M.CATEGORIES.filter(function (x) { return x.id === id; })[0]; return c ? c[lang] : id; }
  function api(path, body) {
    return fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || r.status); e.details = j.details; throw e; } return j; }); });
  }
  function track(name) { try { api('/api/market/event', { name: name }).catch(function () {}); } catch (e) { /* metrics never break the page */ } }
  function badgeEl(verified, sample) {
    if (sample) return el('span', 'badge b-sample', T('sample'));
    return el('span', 'badge ' + (verified ? 'b-ok' : 'b-no'), verified ? '✔ ' + T('verified') : T('notVerified'));
  }
  function errText(e) { return T('err') + (e.details ? e.details.map(E).join(' ') : e.message); }

  /* ---------- views ---------- */
  function viewCatalog(v) {
    var top = el('section', 'card');
    var inp = el('input'); inp.type = 'search'; inp.id = 'q'; inp.placeholder = T('search'); inp.value = state.q; inp.setAttribute('aria-label', T('search'));
    top.appendChild(inp);
    var chips = el('div', 'chips'); chips.setAttribute('role', 'group');
    [{ id: '', vi: T('all'), en: T('all') }].concat(M.CATEGORIES).forEach(function (c) {
      var b = el('button', state.cat === c.id ? 'on' : '', c[lang]); b.type = 'button';
      b.addEventListener('click', function () { state.cat = c.id; render(); }); chips.appendChild(b);
    });
    top.appendChild(chips); top.appendChild(el('p', 'muted', T('sampleNote'))); v.appendChild(top);
    var grid = el('div', 'grid'); grid.id = 'items'; v.appendChild(grid);
    var t; inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { state.q = inp.value; loadItems(grid); }, 250); });
    loadItems(grid);
  }
  function loadItems(grid) {
    var qs = '?cat=' + encodeURIComponent(state.cat) + '&q=' + encodeURIComponent(state.q);
    return api('/api/market/listings' + qs).then(function (j) {
      grid.textContent = '';
      if (!j.items.length) { grid.appendChild(el('p', 'muted', T('empty'))); return; }
      j.items.forEach(function (it) {
        var a = el('a', 'item'); a.href = '#/item/' + it.id; a.setAttribute('data-id', it.id);
        var h = el('h3', null, it.title); if (it.sample) h.appendChild(badgeEl(false, true)); a.appendChild(h);
        a.appendChild(el('div', 'price', M.formatPrice(it.price)));
        var meta = el('div', 'meta', (it.kind === 'service' ? T('service') : T('goods')) + ' · ' + catName(it.category) + ' · ' + it.area);
        a.appendChild(meta);
        if (it.seller) { var s = el('div', 'meta', T('seller') + ': ' + it.seller.displayName); s.appendChild(badgeEl(it.seller.verified, it.seller.sample)); a.appendChild(s); }
        grid.appendChild(a);
      });
      document.body.setAttribute('data-items', String(j.items.length));
    }).catch(function (e) { grid.textContent = ''; grid.appendChild(el('p', 'err', errText(e))); });
  }

  function viewItem(v, id) {
    return api('/api/market/listings/' + encodeURIComponent(id)).then(function (it) {
      var c = el('section', 'card'); c.id = 'item';
      var back = el('a', null, T('back')); back.href = '#/'; c.appendChild(back);
      var h = el('h2', null, it.title); if (it.sample) h.appendChild(badgeEl(false, true)); c.appendChild(h);
      c.appendChild(el('p', 'price', M.formatPrice(it.price)));
      c.appendChild(el('p', 'meta', (it.kind === 'service' ? T('service') : T('goods')) + ' · ' + catName(it.category) + ' · ' + T('area') + ': ' + it.area + ' · ' + it.sold + ' ' + T('sold')));
      c.appendChild(el('p', null, it.description));
      if (it.seller) {
        var sp = el('p'); var a = el('a', null, T('seller') + ': ' + it.seller.displayName); a.href = '#/seller/' + it.seller.id; a.id = 'seller-link';
        sp.appendChild(a); sp.appendChild(badgeEl(it.seller.verified, it.seller.sample)); c.appendChild(sp);
      }
      var b = el('button', 'primary', T('buy')); b.type = 'button'; b.id = 'buy'; c.appendChild(b);
      var r = el('p', 'muted', T('buyNote')); r.id = 'pay-r'; r.setAttribute('aria-live', 'polite'); c.appendChild(r);
      c.appendChild(el('p', 'warn', T('safety')));
      b.addEventListener('click', function () { track('pay_start'); buy(it); });
      var sh = el('button', null, T('share')); sh.type = 'button'; sh.id = 'share'; c.insertBefore(sh, r.nextSibling);
      sh.addEventListener('click', function () {
        var link = location.origin + '/cho/#/item/' + it.id;
        var done = function () { sh.textContent = T('copied'); track('share_copy'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { sh.textContent = link; });
        else sh.textContent = link;
      });
      track('item_view');
      v.appendChild(c);
    }).catch(function (e) { v.appendChild(el('p', 'err', errText(e))); });
  }

  function viewSeller(v, id) {
    return api('/api/market/sellers/' + encodeURIComponent(id)).then(function (s) {
      var c = el('section', 'card'); c.id = 'seller';
      var back = el('a', null, T('back')); back.href = '#/'; c.appendChild(back);
      var h = el('h2', null, s.displayName); h.appendChild(badgeEl(s.badge.verified, s.sample)); c.appendChild(h);
      c.appendChild(el('p', 'meta', T('area') + ': ' + s.area));
      if (s.bio) c.appendChild(el('p', null, s.bio));
      if (s.contact) c.appendChild(el('p', 'meta', T('contact') + ': ' + s.contact));
      if (s.links.length) { c.appendChild(el('p', 'meta', T('links'))); var ul0 = el('ul'); s.links.forEach(function (l) { var li = el('li'); li.appendChild(el('code', null, l)); ul0.appendChild(li); }); c.appendChild(ul0); }
      var bc = el('div', 'card'); bc.id = 'badge'; bc.appendChild(el('h3', null, T('badgeTitle')));
      var ul = el('ul', 'checks');
      s.badge.checks.forEach(function (ck) { var li = el('li', ck.required ? (ck.pass ? 'pass' : 'fail') : (ck.pass ? 'pass' : 'opt'), T('c_' + ck.id)); li.setAttribute('data-check', ck.id); ul.appendChild(li); });
      bc.appendChild(ul); bc.appendChild(el('p', 'muted', T('badgeHow'))); if (s.sample) bc.appendChild(el('p', 'muted', T('sampleNote')));
      c.appendChild(bc);
      c.appendChild(el('h3', null, T('listings')));
      var g = el('div', 'grid');
      s.listings.forEach(function (it) { var a = el('a', 'item'); a.href = '#/item/' + it.id; a.appendChild(el('h3', null, it.title)); a.appendChild(el('div', 'price', M.formatPrice(it.price))); g.appendChild(a); });
      c.appendChild(g); v.appendChild(c);
    }).catch(function (e) { v.appendChild(el('p', 'err', errText(e))); });
  }

  function field(form, key, tag, attrs) {
    var id = 'f-' + key; var l = el('label', null, T('f_' + key)); l.setAttribute('for', id); form.appendChild(l);
    var i = el(tag || 'input'); i.id = id; Object.keys(attrs || {}).forEach(function (k) { i.setAttribute(k, attrs[k]); }); form.appendChild(i); return i;
  }
  function viewSell(v) {
    track('sell_view');
    var c = el('section', 'card'); c.id = 'sell'; c.appendChild(el('h2', null, T('sellTitle'))); c.appendChild(el('p', 'warn', T('rules')));
    if (!auth) { c.appendChild(el('p', null, T('signFirst'))); var b = el('button', 'primary', T('signin')); b.type = 'button'; b.addEventListener('click', function () { signIn().then(render); }); c.appendChild(b); v.appendChild(c); return; }
    var f1 = el('form'); f1.appendChild(el('h3', null, T('profile')));
    var n = field(f1, 'name', 'input', { maxlength: '40', required: '' }), ar = field(f1, 'area', 'input', { maxlength: '60' }), bio = field(f1, 'bio', 'textarea', { maxlength: '300', rows: '2' });
    var ct = field(f1, 'contact', 'input', { maxlength: '120' }), lk = field(f1, 'links', 'textarea', { rows: '2' });
    var sb = el('button', 'primary', T('saveProfile')); sb.type = 'submit'; f1.appendChild(sb); var r1 = el('p', null); r1.setAttribute('aria-live', 'polite'); f1.appendChild(r1);
    f1.addEventListener('submit', function (ev) { ev.preventDefault();
      api('/api/market/sellers/me', { accessToken: auth.accessToken, displayName: n.value, area: ar.value, bio: bio.value, contact: ct.value, links: lk.value.split('\n') })
        .then(function (s) { r1.className = 'ok'; r1.textContent = T('saved') + ' ' + (s.badge.verified ? '✔ ' + T('verified') : T('notVerified')); auth.sellerId = s.id; })
        .catch(function (e) { r1.className = 'err'; r1.textContent = errText(e); }); });
    c.appendChild(f1);
    var f2 = el('form'); f2.appendChild(el('h3', null, T('newListing')));
    var ti = field(f2, 'title', 'input', { maxlength: '80' }), de = field(f2, 'desc', 'textarea', { maxlength: '600', rows: '3' });
    var ca = field(f2, 'cat', 'select'); M.CATEGORIES.forEach(function (x) { var o = el('option', null, x[lang]); o.value = x.id; ca.appendChild(o); });
    var ki = field(f2, 'kind', 'select'); [['goods', T('goods')], ['service', T('service')]].forEach(function (x) { var o = el('option', null, x[1]); o.value = x[0]; ki.appendChild(o); });
    var pr = field(f2, 'price', 'input', { type: 'number', min: String(M.PRICE_MIN), max: String(M.PRICE_MAX), step: '0.01', inputmode: 'decimal' });
    var ar2 = field(f2, 'area', 'input', { maxlength: '60' }); ar2.id = 'f-area2';
    var ackWrap = el('label', 'ack'); ackWrap.setAttribute('for', 'f-ack');
    var ack = el('input'); ack.type = 'checkbox'; ack.id = 'f-ack'; ack.required = true; ackWrap.appendChild(ack); ackWrap.appendChild(document.createTextNode(' ' + T('ack')));
    f2.appendChild(ackWrap);
    var pb = el('button', 'primary', T('post')); pb.type = 'submit'; f2.appendChild(pb); var r2 = el('p', null); r2.setAttribute('aria-live', 'polite'); f2.appendChild(r2);
    f2.addEventListener('submit', function (ev) { ev.preventDefault();
      if (!ack.checked) { r2.className = 'err'; r2.textContent = T('needAck'); return; }   // client-side gate; the server enforces it again
      api('/api/market/listings', { testOnlyAck: true, accessToken: auth.accessToken, title: ti.value, description: de.value, category: ca.value, kind: ki.value, price: parseFloat(pr.value), area: ar2.value })
        .then(function (it) { r2.className = 'ok'; r2.textContent = T('posted'); location.hash = '#/item/' + it.id; })
        .catch(function (e) { r2.className = 'err'; r2.textContent = errText(e); }); });
    c.appendChild(f2); v.appendChild(c);
  }

  function render() {
    var v = $('view'); v.textContent = '';
    var h = location.hash.replace(/^#/, '') || '/', m, p;
    if ((m = /^\/item\/([A-Za-z0-9-]{1,64})$/.exec(h))) { document.body.setAttribute('data-view', 'item'); p = viewItem(v, m[1]); }
    else if ((m = /^\/seller\/([A-Za-z0-9-]{1,64})$/.exec(h))) { document.body.setAttribute('data-view', 'seller'); p = viewSeller(v, m[1]); }
    else if (h === '/sell') { document.body.setAttribute('data-view', 'sell'); viewSell(v); }
    else { document.body.setAttribute('data-view', 'catalog'); viewCatalog(v); }
    return Promise.resolve(p).then(function () { document.body.setAttribute('data-rendered', h); });
  }
  function applyI18n() {
    document.documentElement.lang = lang;
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (n) { n.textContent = T(n.getAttribute('data-i18n')); });
    $('lang').textContent = lang === 'vi' ? 'EN' : 'VI';
    if (auth) $('who').textContent = T('signedAs') + (auth.user.username || '');
  }

  /* ---------- Pi SDK ---------- */
  function piReady() { return typeof window.Pi === 'object' && window.Pi && typeof window.Pi.authenticate === 'function'; }
  function onIncompletePaymentFound(payment) { return api('/api/market/orders/incomplete', { payment: payment }).catch(function () {}); }
  function signIn() {
    if (!piReady()) { $('who').textContent = T('needPi'); return Promise.resolve(null); }
    return window.Pi.authenticate(['username', 'payments'], onIncompletePaymentFound).then(function (a) {
      return api('/api/auth/verify', { accessToken: a.accessToken }).then(function (me) {
        auth = { accessToken: a.accessToken, user: { uid: me.uid, username: me.username } };
        $('who').textContent = T('signedAs') + (me.username || ''); $('signin').hidden = true; return auth;
      });
    }).catch(function (e) { $('who').textContent = errText(e); return null; });
  }
  function buy(it) {
    var r = $('pay-r');
    if (!piReady()) { r.textContent = T('needPi'); return; }
    var go = function () {
      window.Pi.createPayment({ amount: it.price, memo: it.memo, metadata: { kind: 'cho-pi', listingId: it.id } }, {
        onReadyForServerApproval: function (paymentId) { api('/api/market/orders/approve', { paymentId: paymentId }).catch(function (e) { r.className = 'err'; r.textContent = errText(e); }); },
        onReadyForServerCompletion: function (paymentId, txid) {
          api('/api/market/orders/complete', { paymentId: paymentId, txid: txid }).then(function () { r.className = 'ok'; r.textContent = T('paid') + txid; document.body.setAttribute('data-paid', paymentId); })
            .catch(function (e) { r.className = 'err'; r.textContent = errText(e); });
        },
        onCancel: function () { r.textContent = T('cancelled'); },
        onError: function (e) { r.className = 'err'; r.textContent = T('err') + (e && e.message ? e.message : e); }
      });
    };
    if (auth) go(); else signIn().then(function (a) { if (a) go(); });
  }

  function init() {
    if (piReady()) {
      var sb = document.querySelector('meta[name="pi-sandbox"]');
      try { window.Pi.init({ version: '2.0', sandbox: !!(sb && sb.getAttribute('content') === 'true') }); } catch (e) {}
    }
    $('signin').addEventListener('click', function () { signIn().then(render); });
    $('lang').addEventListener('click', function () { lang = lang === 'vi' ? 'en' : 'vi'; try { localStorage.setItem('cho_lang', lang); } catch (e) {} applyI18n(); render(); });
    window.addEventListener('hashchange', render);
    applyI18n();
    var first = piReady() ? signIn() : Promise.resolve(null);
    first.then(render).then(function () { document.body.setAttribute('data-ready', '1'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.__ChoPiI18N = I18N;
})();
