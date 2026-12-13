'use strict';
/* LinkGuard - pure, deterministic safety checks for Pi ecosystem users (browser + Node). No DOM, no network. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LinkGuardCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Official registrable domains (verified from minepi.com pages / developer docs). Anything else is NOT official.
  var OFFICIAL = ['minepi.com', 'pinet.com'];
  // Official code hosting paths (host + path prefix).
  var OFFICIAL_PATHS = [
    { host: 'github.com', prefix: '/pi-apps/' },
    { host: 'github.com', prefix: '/pi-node/' },
    { host: 'pi-apps.github.io', prefix: '/' }
  ];
  var SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'cutt.ly', 'rebrand.ly', 'ow.ly', 'shorturl.at', 'rb.gy', 't.ly', 's.id'];
  var RISKY_TLDS = ['zip', 'mov', 'xyz', 'top', 'click', 'icu', 'buzz', 'rest', 'cfd', 'sbs', 'monster', 'cyou', 'lol', 'quest', 'gq', 'tk', 'ml', 'cf', 'ga'];
  var FREE_HOSTS = ['zohomail.com', 'gmail.com', 'outlook.com', 'yahoo.com', 'proton.me', 'web.app', 'firebaseapp.com', 'vercel.app',
    'netlify.app', 'pages.dev', 'github.io', 'glitch.me', 'weebly.com', 'wixsite.com', 'blogspot.com', 'sites.google.com', 'forms.gle', 'telegra.ph'];
  // Multi-label public suffixes we need for registrable-domain extraction (small, explicit list).
  var MULTI_SUFFIX = ['com.vn', 'net.vn', 'org.vn', 'co.uk', 'com.br', 'com.ng', 'co.id', 'com.ph', 'co.kr', 'co.in', 'com.au', 'co.jp'];
  // Unicode confusables -> ASCII skeleton (subset that matters for latin lookalikes).
  var CONFUSABLE = {
    '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0443': 'y', '\u0445': 'x', '\u0456': 'i', '\u0458': 'j',
    '\u04cf': 'l', '\u0501': 'd', '\u051b': 'q', '\u051d': 'w', '\u0261': 'g', '\u0131': 'i', '\u03bf': 'o', '\u03b9': 'i', '\u03c1': 'p',
    '\u03bd': 'v', '\u0391': 'a', '\u0392': 'b', '\u0395': 'e', '\u0397': 'h', '\u0399': 'i', '\u039a': 'k', '\u039c': 'm', '\u039d': 'n',
    '\u039f': 'o', '\u03a1': 'p', '\u03a4': 't', '\u03a7': 'x', '\u0406': 'i', '\u0410': 'a', '\u0415': 'e', '\u041e': 'o', '\u0420': 'p',
    '\u0421': 'c', '\u0425': 'x', '\u00ed': 'i', '\u00ec': 'i', '\u00e9': 'e', '\u00f3': 'o', '\u00e0': 'a', '\u00e1': 'a'
  };
  var DIGIT_LOOK = { '0': 'o', '1': 'l', '3': 'e', '5': 's', '7': 't', '4': 'a', '8': 'b' };


  /* RFC 3492 punycode decoder for one label (no deps; browser-safe). Returns null on malformed input. */
  function punyDecodeLabel(label) {
    var base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700, n = 128, bias = 72, i = 0, out = [];
    var input = label, b = input.lastIndexOf('-');
    if (b > 0) { for (var j = 0; j < b; j++) { if (input.charCodeAt(j) >= 128) return null; out.push(input.charCodeAt(j)); } }
    var pos = b > 0 ? b + 1 : 0;
    function adapt(delta, numPoints, first) {
      var k = 0; delta = first ? Math.floor(delta / damp) : delta >> 1; delta += Math.floor(delta / numPoints);
      for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
      return Math.floor(k + (base - tMin + 1) * delta / (delta + skew));
    }
    while (pos < input.length) {
      var oldi = i, w = 1;
      for (var k = base; ; k += base) {
        if (pos >= input.length) return null;
        var c = input.charCodeAt(pos++);
        var digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
        if (digit >= base) return null;
        i += digit * w;
        var t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
        if (i > 1114111 * 4) return null;
      }
      bias = adapt(i - oldi, out.length + 1, oldi === 0);
      n += Math.floor(i / (out.length + 1)); i %= out.length + 1;
      if (n > 1114111) return null;
      out.splice(i++, 0, n);
    }
    return String.fromCodePoint.apply(null, out);
  }
  function toUnicodeHost(host) {
    return host.split('.').map(function (l) { if (l.indexOf('xn--') !== 0) return l; var d = punyDecodeLabel(l.slice(4)); return d == null ? l : d.toLowerCase(); }).join('.');
  }

  function lower(s) { return String(s == null ? '' : s).trim().toLowerCase(); }

  function skeleton(s) {
    var out = '';
    var t = lower(s);
    for (var i = 0; i < t.length; i++) { var ch = t[i]; out += CONFUSABLE[ch] || ch; }
    return out.replace(/rn/g, 'm').replace(/vv/g, 'w');
  }
  function digitFold(s) { return s.replace(/[0134578]/g, function (d) { return DIGIT_LOOK[d]; }); }

  function levenshtein(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1), i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
  }

  /* Parse anything a user may paste ("wallet.pinet.com", "hxxps://...", "https://a.b/c?d") into {host, path, scheme}. */
  function parseLink(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    s = s.replace(/^hxxp/i, 'http').replace(/\[\.\]|\(\.\)|\{\.\}/g, '.');
    var scheme = null;
    var m = /^([a-z][a-z0-9+.-]*):\/\//i.exec(s);
    if (m) { scheme = m[1].toLowerCase(); s = s.slice(m[0].length); }
    else if (/^(javascript|data|vbscript):/i.test(s)) { return { scheme: s.split(':')[0].toLowerCase(), host: '', path: '', userinfo: false, port: null, raw: raw }; }
    var cut = s.search(/[\/?#]/);
    var authority = cut === -1 ? s : s.slice(0, cut);
    var path = cut === -1 ? '/' : s.slice(cut);
    if (path[0] !== '/') path = '/' + path;
    var userinfo = false;
    var at = authority.lastIndexOf('@');
    if (at !== -1) { userinfo = true; authority = authority.slice(at + 1); }
    var port = null;
    var pm = /:(\d{1,5})$/.exec(authority);
    if (pm) { port = parseInt(pm[1], 10); authority = authority.slice(0, pm.index); }
    var host = authority.toLowerCase().replace(/\.+$/, '');
    if (!host || /\s/.test(host)) return null;
    return { scheme: scheme, host: host, path: path, userinfo: userinfo, port: port, raw: raw };
  }

  function isIp(host) { return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.indexOf(':') !== -1; }

  function registrable(host) {
    var parts = host.split('.');
    if (parts.length <= 2) return host;
    var last2 = parts.slice(-2).join('.');
    if (MULTI_SUFFIX.indexOf(last2) !== -1) return parts.slice(-3).join('.');
    return last2;
  }

  function isOfficial(p) {
    if (!p || !p.host) return false;
    var reg = registrable(p.host);
    if (OFFICIAL.indexOf(reg) !== -1 && p.host === skeleton(p.host) && !/^xn--|\.xn--/.test(p.host)) return true;
    for (var i = 0; i < OFFICIAL_PATHS.length; i++) {
      var o = OFFICIAL_PATHS[i];
      if (p.host === o.host && lower(p.path).indexOf(o.prefix) === 0) return true;
    }
    return false;
  }

  /* Is this registrable domain an imitation of an official one? Returns the imitated domain or null. */
  function imitationOf(host) {
    var reg = registrable(host);
    var label = reg.split('.')[0];
    var skel = digitFold(skeleton(label));
    for (var i = 0; i < OFFICIAL.length; i++) {
      var off = OFFICIAL[i], offLabel = off.split('.')[0];
      if (reg === off) continue;
      if (skel === offLabel) return off;                                  // homoglyph / digit swap: m1nepi, pinеt (cyrillic)
      if (offLabel.length >= 5 && levenshtein(skel, offLabel) <= 1) return off;   // typo: minepl, mlnepi, minep1
      var squashed = skel.replace(/[-_.]/g, '');
      if (squashed.indexOf(offLabel) !== -1) return off;                  // combo-squat: minepi-wallet, pinetverify
      // official name used as a sub-label on a foreign domain: minepi.com.verify-now.xyz / pinet.secure-login.top
      var labels = host.split('.');
      for (var k = 0; k < labels.length - 2; k++) {
        if (digitFold(skeleton(labels[k])) === offLabel) return off;
      }
    }
    return null;
  }

  var SEED_WORDS_RX = /\b(pass\s?phrase|seed\s?phrase|secret\s?phrase|recovery\s?phrase|24[\s-]?words?|private\s?key|mnemonic|cụm\s?mật\s?khẩu|cụm\s?từ\s?bí\s?mật|24\s?từ|khóa\s?bí\s?mật)\b/i;
  var URGENCY_RX = /\b(urgent|immediately|within\s+\d+\s*(h|hours?|minutes?)|last\s+chance|account\s+(will\s+be\s+)?(locked|suspended|deleted)|verify\s+now|khẩn|gấp|ngay\s+lập\s+tức|bị\s+khóa|hết\s+hạn\s+hôm\s+nay)\b/i;
  var REWARD_RX = /\b(airdrop|free\s+pi|bonus|double\s+your|giveaway|claim\s+(your\s+)?(reward|pi)|unlock\s+(your\s+)?(locked\s+)?pi|mở\s+khóa\s+pi|nhận\s+thưởng|tặng\s+pi)\b/i;
  var MIGRATE_RX = /\b(kyc|migrat(e|ion)|unlock|mainnet\s+balance|di\s+chuyển|xác\s+minh)\b/i;

  /* Heuristic: does the text contain something that looks like a pasted 12/24-word phrase? */
  function looksLikePhrase(text) {
    var words = lower(text).replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
    var run = 0, best = 0;
    for (var i = 0; i < words.length; i++) {
      if (/^[a-z]{3,8}$/.test(words[i])) { run++; if (run > best) best = run; } else run = 0;
    }
    var hasPunct = /[.,!?;:]/.test(text);
    return best >= 24 || (best >= 12 && !hasPunct && words.length <= 26);
  }

  var LINK_RX = /((?:https?|hxxps?):\/\/[^\s<>"')]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,24}(?:\/[^\s<>"')]*)?)/gi;
  function extractLinks(text) {
    var out = [], seen = {}, m;
    var t = String(text || '').replace(/\[\.\]|\(\.\)/g, '.');
    LINK_RX.lastIndex = 0;
    while ((m = LINK_RX.exec(t)) !== null) {
      var l = m[1].replace(/[.,;:!?]+$/, '');
      if (/^\d+(\.\d+)+$/.test(l)) continue;
      if (!seen[l.toLowerCase()]) { seen[l.toLowerCase()] = 1; out.push(l); }
    }
    return out;
  }

  var LEVEL_ORDER = { safe: 0, unknown: 1, caution: 2, danger: 3 };
  function worst(a, b) { return LEVEL_ORDER[a] >= LEVEL_ORDER[b] ? a : b; }

  /* Check one link. Returns {level: safe|unknown|caution|danger, host, reasons:[codes]} */
  function checkLink(raw) {
    var p = parseLink(raw);
    if (!p) return { level: 'unknown', host: '', reasons: ['unparseable'] };
    var reasons = [], level = 'unknown';
    if (p.scheme && ['javascript', 'data', 'vbscript', 'file'].indexOf(p.scheme) !== -1) return { level: 'danger', host: p.host, reasons: ['dangerous_scheme'] };
    if (isOfficial(p)) {
      level = 'safe'; reasons.push('official_domain');
      if (p.scheme === 'http') { level = 'caution'; reasons.push('no_https'); }
      if (p.userinfo) { level = 'danger'; reasons.push('userinfo_trick'); }
      return { level: level, host: p.host, reasons: reasons };
    }
    var uhost = toUnicodeHost(p.host);
    var imit = imitationOf(uhost);
    if (imit) { level = 'danger'; reasons.push('imitates:' + imit); }
    if (/xn--/.test(p.host) || uhost !== skeleton(uhost)) { level = worst(level, 'caution'); reasons.push('punycode_or_unicode'); }
    if (p.userinfo) { level = 'danger'; reasons.push('userinfo_trick'); }
    if (isIp(p.host)) { level = worst(level, 'caution'); reasons.push('raw_ip'); }
    var reg = registrable(p.host);
    if (SHORTENERS.indexOf(reg) !== -1 || SHORTENERS.indexOf(p.host) !== -1) { level = worst(level, 'caution'); reasons.push('url_shortener'); }
    var tld = p.host.split('.').pop();
    if (RISKY_TLDS.indexOf(tld) !== -1) { level = worst(level, 'caution'); reasons.push('risky_tld'); }
    for (var i = 0; i < FREE_HOSTS.length; i++) {
      var fh = FREE_HOSTS[i];
      if (p.host === fh || p.host.slice(-(fh.length + 1)) === '.' + fh || (fh.indexOf('/') === -1 && reg === fh)) { level = worst(level, 'caution'); reasons.push('free_hosting'); break; }
    }
    if (p.port && [80, 443].indexOf(p.port) === -1) { level = worst(level, 'caution'); reasons.push('odd_port'); }
    if (p.scheme === 'http') { level = worst(level, 'caution'); reasons.push('no_https'); }
    if (/(wallet|passphrase|unlock|kyc|verify|migrat|airdrop|claim)/i.test(p.host + p.path)) { level = worst(level, 'caution'); reasons.push('bait_words_in_url'); }
    if (!reasons.length) reasons.push('not_official');
    return { level: level, host: p.host, reasons: reasons };
  }

  /* Check a whole message (email/DM/post). */
  function checkMessage(text) {
    var t = String(text || '');
    var links = extractLinks(t).map(function (l) { var r = checkLink(l); r.link = l; return r; });
    var reasons = [], level = 'safe';
    links.forEach(function (r) { level = worst(level, r.level); });
    var asksSecret = SEED_WORDS_RX.test(t);
    if (asksSecret) { level = worst(level, 'caution'); reasons.push('mentions_passphrase'); }
    if (asksSecret && links.some(function (r) { return r.level !== 'safe'; })) { level = 'danger'; reasons.push('passphrase_plus_unofficial_link'); }
    if (URGENCY_RX.test(t)) { level = worst(level, 'caution'); reasons.push('urgency_pressure'); }
    if (REWARD_RX.test(t)) { level = worst(level, 'caution'); reasons.push('reward_bait'); }
    if (MIGRATE_RX.test(t) && links.some(function (r) { return r.level !== 'safe'; })) { level = 'danger'; reasons.push('kyc_migration_bait'); }
    if (looksLikePhrase(t)) { level = 'danger'; reasons.push('contains_phrase_like_words'); }
    if (!reasons.length && !links.length) reasons.push('no_signals');
    return { level: level, reasons: reasons, links: links };
  }

  /* Daily safety quiz (deterministic rotation by UTC day). */
  var QUIZ = [
    { id: 'q1', answer: 1, en: { q: 'Where may you type your wallet passphrase?', a: ['In any app that says it is official', 'Only in the official Pi Wallet (wallet.pinet.com) inside Pi Browser', 'In a support chat when an admin asks'] },
      vi: { q: 'Bạn được nhập cụm mật khẩu ví ở đâu?', a: ['Ở bất kỳ app nào tự nhận là chính thức', 'Chỉ trong Pi Wallet chính thức (wallet.pinet.com) trong Pi Browser', 'Trong chat hỗ trợ khi admin yêu cầu'] } },
    { id: 'q2', answer: 0, en: { q: 'A message from "pi-network-support@zohomail.com" asks you to re-verify KYC. What is it?', a: ['Phishing - official mail never comes from free mail hosts', 'Official Core Team notice', 'Safe if the logo looks right'] },
      vi: { q: 'Thư từ "pi-network-support@zohomail.com" yêu cầu xác minh lại KYC. Đó là gì?', a: ['Lừa đảo - thư chính thức không gửi từ dịch vụ mail miễn phí', 'Thông báo chính thức của Core Team', 'An toàn nếu logo giống'] } },
    { id: 'q3', answer: 2, en: { q: 'Which domain is an imitation?', a: ['minepi.com', 'wallet.pinet.com', 'minepi-wallet.top'] },
      vi: { q: 'Tên miền nào là hàng giả?', a: ['minepi.com', 'wallet.pinet.com', 'minepi-wallet.top'] } },
    { id: 'q4', answer: 1, en: { q: 'Someone offers to "unlock your locked Pi" for a fee. You should...', a: ['Pay a small test amount first', 'Ignore and report - nobody can unlock lockups for a fee', 'Send your passphrase so they can check'] },
      vi: { q: 'Có người đề nghị "mở khóa Pi bị khóa" có thu phí. Bạn nên...', a: ['Gửi thử một ít trước', 'Bỏ qua và báo cáo - không ai mở khóa lockup được bằng phí', 'Gửi cụm mật khẩu để họ kiểm tra'] } },
    { id: 'q5', answer: 0, en: { q: 'A short link (bit.ly/...) claims to be the official KYC page. Best move?', a: ['Do not open it; go to the official app/page yourself', 'Open it, it is probably fine', 'Forward it to friends to check'] },
      vi: { q: 'Một link rút gọn (bit.ly/...) tự nhận là trang KYC chính thức. Cách tốt nhất?', a: ['Không mở; tự vào app/trang chính thức', 'Mở thử, chắc không sao', 'Chuyển cho bạn bè kiểm tra'] } }
  ];
  function quizOfDay(epochMs) {
    var day = Math.floor((typeof epochMs === 'number' ? epochMs : Date.now()) / 86400000);
    return QUIZ[((day % QUIZ.length) + QUIZ.length) % QUIZ.length];
  }

  /* Streak bookkeeping (pure): state {lastDay, streak, best} -> new state after answering correctly on 'day'. */
  function updateStreak(state, epochMs, correct) {
    var s = state && typeof state === 'object' ? state : {};
    var day = Math.floor(epochMs / 86400000);
    var streak = s.streak || 0, best = s.best || 0, last = typeof s.lastDay === 'number' ? s.lastDay : null;
    if (last === day) return { lastDay: last, streak: streak, best: best, already: true };
    if (!correct) return { lastDay: day, streak: 0, best: best };
    streak = last === day - 1 ? streak + 1 : 1;
    return { lastDay: day, streak: streak, best: Math.max(best, streak) };
  }

  return {
    OFFICIAL: OFFICIAL, toUnicodeHost: toUnicodeHost, parseLink: parseLink, registrable: registrable, isOfficial: isOfficial, skeleton: skeleton,
    levenshtein: levenshtein, imitationOf: imitationOf, checkLink: checkLink, checkMessage: checkMessage,
    extractLinks: extractLinks, looksLikePhrase: looksLikePhrase, quizOfDay: quizOfDay, updateStreak: updateStreak, QUIZ: QUIZ
  };
});
