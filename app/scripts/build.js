'use strict';
/* Build: src/ -> public/ (or $OUT_DIR). Env: PI_SANDBOX=true|false (default false), CONTACT (privacy contact line). */
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.OUT_DIR || path.join(ROOT, 'public');
const sandbox = process.env.PI_SANDBOX === 'true' ? 'true' : 'false';
const contact = process.env.CONTACT || 'Contact: open an issue on the project repository or message the developer through the app listing.';
const date = new Date().toISOString().slice(0, 10);
fs.mkdirSync(OUT, { recursive: true });
for (const f of ['index.html', 'app.js', 'core.js', 'styles.css', 'privacy.html', 'cho.html', 'cho.js', 'cho.css', 'market-core.js']) {
  let s = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
  s = s.replace(/__SANDBOX__/g, sandbox).replace(/__DATE__/g, date).replace(/__CONTACT__/g, contact.replace(/[<>&]/g, ''));
  fs.writeFileSync(path.join(OUT, f), s);
}
// validation-key.txt is required by Pi to verify domain ownership; Li pastes the key from the Developer Console at deploy time.
if (process.env.PI_VALIDATION_KEY) fs.writeFileSync(path.join(OUT, 'validation-key.txt'), process.env.PI_VALIDATION_KEY.trim());
console.log('built ' + OUT + ' (sandbox=' + sandbox + ')');
