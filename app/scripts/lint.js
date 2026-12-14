'use strict';
/* Zero-dependency lint: syntax check every JS file, forbid secrets / exchange-trading language / inline scripts. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..'); let bad = 0;
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { if (['node_modules', '.git', 'public', 'data'].includes(f)) continue; const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } })(ROOT);
for (const f of files) {
  const rel = path.relative(ROOT, f), s = fs.readFileSync(f, 'utf8');
  if (f.endsWith('.js')) { try { new vm.Script(s.replace(/^#!.*\n/, ''), { filename: rel }); } catch (e) { console.error('SYNTAX ' + rel + ': ' + e.message); bad++; } }
  if (rel !== path.join('scripts', 'lint.js') && /(sk_live_|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16})/.test(s)) { console.error('SECRET-LIKE ' + rel); bad++; }
  // market-core.js IS the compliance blocklist (it must name the exchanges/phrases it blocks), so it is exempt here and covered by tests/market-core.test.js.
  if (rel.startsWith('src' + path.sep) && rel !== path.join('src', 'market-core.js') && /\b(okx|binance|bybit|exchange rate|buy pi|sell pi|price of pi|trading)\b/i.test(s)) { console.error('EXCHANGE/TRADING LANGUAGE in ' + rel); bad++; }
  if (rel.endsWith('.html') && /<script>(?!\s*<\/script>)/.test(s)) { console.error('INLINE SCRIPT in ' + rel + ' (blocked by CSP)'); bad++; }
  if (/\s+$/m.test(s.split('\n').filter(Boolean).join('\n')) && false) bad++;
}
if (bad) { console.error(bad + ' lint error(s)'); process.exit(1); }
console.log('lint ok: ' + files.length + ' files');
