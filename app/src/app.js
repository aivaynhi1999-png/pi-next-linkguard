'use strict';
/* LinkGuard UI. Depends on window.LinkGuardCore; window.Pi is optional (present inside Pi Browser). */
(function () {
  var C = window.LinkGuardCore;
  var I18N = {
    en: { title: 'LinkGuard', tagline: 'Check a link or message before you tap it.', signin: 'Sign in with Pi', checkTitle: 'Check a link or message',
      checkLabel: 'Paste a link, email or chat message', checkPh: 'Paste a link, email or chat message', checkBtn: 'Check', reportBtn: 'Report as scam',
      quizTitle: 'Daily 20-second safety quiz', streak: 'Streak', best: 'Best', topTitle: 'Domains reported by the community',
      topNote: 'Shown only after several verified users report the same domain.', rulesTitle: 'Three rules that stop most scams',
      r1: 'Type your wallet passphrase only in the official wallet (wallet.pinet.com) inside Pi Browser. Nobody else ever needs it.',
      r2: 'Official pages live on minepi.com and pinet.com. Look-alike domains, short links and free mail addresses are red flags.',
      r3: 'Nobody can unlock, speed up or "verify" your balance for a fee.', supportBtn: 'Support LinkGuard (0.1 π)', privacy: 'Privacy',
      disclaimer: 'Independent community tool. Not affiliated with the Pi Core Team. Checks are heuristics: when in doubt, do not tap.',
      lv_safe: 'Official domain', lv_unknown: 'Not an official domain - be careful', lv_caution: 'Suspicious - do not enter anything', lv_danger: 'DANGER - likely scam',
      empty: 'Paste something first.', correct: 'Correct!', wrong: 'Not quite. The right answer is highlighted.', done: 'Come back tomorrow for a new question.',
      needPi: 'Open this app in Pi Browser to sign in.', signedAs: 'Signed in as ', reported: 'Thanks - reported. Reporters for this domain: ',
      noTop: 'No domain has enough reports yet.', supportOk: 'Thank you for supporting LinkGuard!', supportCancel: 'Payment cancelled.', err: 'Something went wrong: ',
      rs: { official_domain: 'Domain belongs to the official Pi ecosystem.', no_https: 'Uses http instead of https.', userinfo_trick: 'Uses the user@host trick to hide the real address.',
        dangerous_scheme: 'Script/data link - never open.', punycode_or_unicode: 'Uses look-alike (unicode) letters.', raw_ip: 'Points to a raw IP address.',
        url_shortener: 'Short link hides the real destination.', risky_tld: 'Domain ending often used by scams.', free_hosting: 'Free hosting / free mail - officials never use it.',
        odd_port: 'Unusual port number.', bait_words_in_url: 'Address contains bait words (wallet, KYC, unlock, claim...).', not_official: 'Not an official domain.',
        imitates: 'Imitates the official domain ', mentions_passphrase: 'Talks about your passphrase / secret words.', passphrase_plus_unofficial_link: 'Asks for secret words AND links outside official domains.',
        urgency_pressure: 'Pressure / urgency language.', reward_bait: 'Free reward / unlock bait.', kyc_migration_bait: 'KYC / migration / unlock topic with an unofficial link.',
        contains_phrase_like_words: 'Looks like a pasted 12/24-word phrase. Never share it - if you sent it to anyone, move your funds now.', no_signals: 'No warning signs found.', unparseable: 'Could not read this link.' } },
    vi: { title: 'LinkGuard', tagline: 'Kiểm tra link hoặc tin nhắn trước khi bấm.', signin: 'Đăng nhập bằng Pi', checkTitle: 'Kiểm tra link hoặc tin nhắn',
      checkLabel: 'Dán link, email hoặc tin nhắn', checkPh: 'Dán link, email hoặc tin nhắn', checkBtn: 'Kiểm tra', reportBtn: 'Báo cáo lừa đảo',
      quizTitle: 'Câu đố an toàn 20 giây mỗi ngày', streak: 'Chuỗi ngày', best: 'Kỷ lục', topTitle: 'Tên miền cộng đồng đã báo cáo',
      topNote: 'Chỉ hiện khi nhiều người dùng đã xác minh cùng báo cáo một tên miền.', rulesTitle: 'Ba quy tắc chặn phần lớn lừa đảo',
      r1: 'Chỉ nhập cụm mật khẩu ví trong ví chính thức (wallet.pinet.com) trong Pi Browser. Không ai khác cần đến nó.',
      r2: 'Trang chính thức nằm trên minepi.com và pinet.com. Tên miền nhái, link rút gọn, địa chỉ mail miễn phí là dấu hiệu đỏ.',
      r3: 'Không ai có thể mở khóa, tăng tốc hay "xác minh" số dư của bạn để lấy phí.', supportBtn: 'Ủng hộ LinkGuard (0,1 π)', privacy: 'Quyền riêng tư',
      disclaimer: 'Công cụ cộng đồng độc lập, không liên kết với Pi Core Team. Kết quả là ước đoán: nghi ngờ thì đừng bấm.',
      lv_safe: 'Tên miền chính thức', lv_unknown: 'Không phải tên miền chính thức - hãy cẩn thận', lv_caution: 'Đáng ngờ - đừng nhập gì cả', lv_danger: 'NGUY HIỂM - nhiều khả năng lừa đảo',
      empty: 'Hãy dán nội dung trước.', correct: 'Chính xác!', wrong: 'Chưa đúng. Đáp án đúng đã được tô màu.', done: 'Ngày mai quay lại với câu hỏi mới nhé.',
      needPi: 'Mở ứng dụng trong Pi Browser để đăng nhập.', signedAs: 'Đã đăng nhập: ', reported: 'Cảm ơn - đã báo cáo. Số người báo cáo tên miền này: ',
      noTop: 'Chưa có tên miền nào đủ số báo cáo.', supportOk: 'Cảm ơn bạn đã ủng hộ LinkGuard!', supportCancel: 'Đã hủy thanh toán.', err: 'Có lỗi: ',
      rs: { official_domain: 'Tên miền thuộc hệ sinh thái Pi chính thức.', no_https: 'Dùng http thay vì https.', userinfo_trick: 'Dùng mẹo user@host để giấu địa chỉ thật.',
        dangerous_scheme: 'Link script/data - tuyệt đối không mở.', punycode_or_unicode: 'Dùng chữ nhái (unicode).', raw_ip: 'Trỏ tới địa chỉ IP trần.',
        url_shortener: 'Link rút gọn che giấu địa chỉ thật.', risky_tld: 'Đuôi tên miền hay bị kẻ lừa đảo dùng.', free_hosting: 'Hosting/mail miễn phí - bên chính thức không dùng.',
        odd_port: 'Cổng (port) bất thường.', bait_words_in_url: 'Địa chỉ chứa từ mồi (wallet, KYC, unlock, claim...).', not_official: 'Không phải tên miền chính thức.',
        imitates: 'Nhái tên miền chính thức ', mentions_passphrase: 'Nhắc tới cụm mật khẩu / từ bí mật.', passphrase_plus_unofficial_link: 'Đòi từ bí mật VÀ dẫn link ngoài tên miền chính thức.',
        urgency_pressure: 'Lời lẽ hối thúc, gây áp lực.', reward_bait: 'Mồi nhử thưởng miễn phí / mở khóa.', kyc_migration_bait: 'Chủ đề KYC / di chuyển / mở khóa kèm link không chính thức.',
        contains_phrase_like_words: 'Giống một cụm 12/24 từ vừa được dán. Đừng chia sẻ - nếu đã gửi cho ai, hãy chuyển tài sản ngay.', no_signals: 'Không thấy dấu hiệu cảnh báo.', unparseable: 'Không đọc được link này.' } }
  };
  var lang = (navigator.language || 'en').toLowerCase().indexOf('vi') === 0 ? 'vi' : 'en';
  try { var saved = localStorage.getItem('lg_lang'); if (saved === 'en' || saved === 'vi') lang = saved; } catch (e) {}
  var auth = null, lastResult = null;
  var $ = function (id) { return document.getElementById(id); };
  function T(k) { return I18N[lang][k] || I18N.en[k] || k; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function reasonText(code) {
    var rs = I18N[lang].rs;
    if (code.indexOf('imitates:') === 0) return rs.imitates + code.slice(9);
    return rs[code] || code;
  }

  function applyI18n() {
    document.documentElement.lang = lang;
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (n) { n.textContent = T(n.getAttribute('data-i18n')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-ph]'), function (n) { n.setAttribute('placeholder', T(n.getAttribute('data-i18n-ph'))); });
    $('lang').textContent = lang === 'en' ? 'VI' : 'EN';
    renderQuiz(); if (lastResult) renderResult(lastResult);
    if (auth) $('who').textContent = T('signedAs') + (auth.user.username || '');
  }

  function renderResult(r) {
    var box = $('result'); box.textContent = '';
    box.className = 'result lv-' + r.level;
    box.appendChild(el('p', 'verdict', T('lv_' + r.level)));
    var ul = el('ul');
    r.reasons.forEach(function (c) { ul.appendChild(el('li', null, reasonText(c))); });
    (r.links || []).forEach(function (l) {
      var li = el('li', 'lv-' + l.level); li.appendChild(el('code', null, l.host || l.link)); li.appendChild(document.createTextNode(' - ' + T('lv_' + l.level) + ': ' + l.reasons.map(reasonText).join(' ')));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    var reportable = (r.links || []).some(function (l) { return l.level !== 'safe' && l.host; });
    $('report').disabled = !(reportable && auth);
  }

  function onCheck() {
    var text = $('input').value;
    if (!text.trim()) { $('result').textContent = T('empty'); return; }
    lastResult = C.checkMessage(text);
    renderResult(lastResult);
  }

  /* ---- quiz + streak (localStorage only) ---- */
  function loadStreak() { try { return JSON.parse(localStorage.getItem('lg_streak') || '{}'); } catch (e) { return {}; } }
  function saveStreak(s) { try { localStorage.setItem('lg_streak', JSON.stringify(s)); } catch (e) {} }
  function renderQuiz() {
    var q = C.quizOfDay(Date.now()), loc = q[lang], st = loadStreak();
    $('quiz-q').textContent = loc.q; var box = $('quiz-a'); box.textContent = '';
    var answeredToday = st.lastDay === Math.floor(Date.now() / 86400000);
    loc.a.forEach(function (txt, i) {
      var b = el('button', 'ans', txt); b.type = 'button'; b.disabled = answeredToday;
      if (answeredToday && i === q.answer) b.className += ' right';
      b.addEventListener('click', function () { answer(q, i); });
      box.appendChild(b);
    });
    $('quiz-r').textContent = answeredToday ? T('done') : '';
    $('streak').textContent = st.streak || 0; $('best').textContent = st.best || 0;
  }
  function answer(q, i) {
    var s = C.updateStreak(loadStreak(), Date.now(), i === q.answer);
    saveStreak(s); renderQuiz();
    $('quiz-r').textContent = (i === q.answer ? T('correct') : T('wrong')) + ' ' + T('done');
  }

  /* ---- backend ---- */
  function api(path, body) {
    return fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); });
  }
  function loadTop() {
    api('/api/reports/top').then(function (j) {
      var ul = $('top'); ul.textContent = '';
      if (!j.domains.length) { ul.appendChild(el('li', 'muted', T('noTop'))); return; }
      j.domains.forEach(function (d) { var li = el('li'); li.appendChild(el('code', null, d.domain)); li.appendChild(document.createTextNode(' · ' + d.reporters)); ul.appendChild(li); });
    }).catch(function () { /* static hosting without backend: keep section empty */ });
  }

  /* ---- Pi SDK ---- */
  function piReady() { return typeof window.Pi === 'object' && window.Pi && typeof window.Pi.authenticate === 'function'; }
  function onIncompletePaymentFound(payment) { return api('/api/payments/incomplete', { payment: payment }).catch(function () {}); }
  function signIn() {
    if (!piReady()) { $('who').textContent = T('needPi'); return Promise.resolve(null); }
    return window.Pi.authenticate(['username', 'payments'], onIncompletePaymentFound).then(function (a) {
      return api('/api/auth/verify', { accessToken: a.accessToken }).then(function (me) {
        auth = { accessToken: a.accessToken, user: { uid: me.uid, username: me.username } };
        $('who').textContent = T('signedAs') + (me.username || ''); if (lastResult) renderResult(lastResult); return auth;
      });
    }).catch(function (e) { $('who').textContent = T('err') + e.message; return null; });
  }
  function report() {
    if (!auth || !lastResult) return;
    var bad = (lastResult.links || []).filter(function (l) { return l.level !== 'safe' && l.host; })[0];
    if (!bad) return;
    api('/api/report', { accessToken: auth.accessToken, link: bad.link }).then(function (j) { $('result').appendChild(el('p', 'muted', T('reported') + j.reporters)); loadTop(); })
      .catch(function (e) { $('result').appendChild(el('p', 'muted', T('err') + e.message)); });
  }
  function support() {
    var go = function () {
      window.Pi.createPayment({ amount: 0.1, memo: 'Support LinkGuard safety checks', metadata: { kind: 'support' } }, {
        onReadyForServerApproval: function (paymentId) { api('/api/payments/approve', { paymentId: paymentId }).catch(function (e) { $('support-r').textContent = T('err') + e.message; }); },
        onReadyForServerCompletion: function (paymentId, txid) { api('/api/payments/complete', { paymentId: paymentId, txid: txid }).then(function () { $('support-r').textContent = T('supportOk'); }).catch(function (e) { $('support-r').textContent = T('err') + e.message; }); },
        onCancel: function () { $('support-r').textContent = T('supportCancel'); },
        onError: function (e) { $('support-r').textContent = T('err') + (e && e.message ? e.message : e); }
      });
    };
    if (!piReady()) { $('support-r').textContent = T('needPi'); return; }
    if (auth) go(); else signIn().then(function (a) { if (a) go(); });
  }

  function init() {
    if (piReady()) {
      var sb = document.querySelector('meta[name="pi-sandbox"]');
      try { window.Pi.init({ version: '2.0', sandbox: !!(sb && sb.getAttribute('content') === 'true') }); } catch (e) {}
    }
    $('check').addEventListener('click', onCheck);
    $('report').addEventListener('click', report);
    $('signin').addEventListener('click', signIn);
    $('support').addEventListener('click', support);
    $('lang').addEventListener('click', function () { lang = lang === 'en' ? 'vi' : 'en'; try { localStorage.setItem('lg_lang', lang); } catch (e) {} applyI18n(); });
    applyI18n(); loadTop();
    var qp = null; try { qp = new URLSearchParams(location.search).get('check'); } catch (e) {}
    if (qp) { $('input').value = qp.slice(0, 5000); onCheck(); }
    if (piReady()) signIn();   // Pi apps authenticate on load (silent inside Pi Browser)
    document.body.setAttribute('data-ready', '1');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.__LinkGuardI18N = I18N;
})();
