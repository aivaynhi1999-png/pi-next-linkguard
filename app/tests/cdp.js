'use strict';
/* Minimal Chrome DevTools Protocol driver (zero deps; Node >= 22 global WebSocket).
 * Emulates a 375x812 mobile viewport (headless Chrome's window has a ~500px minimum, so --window-size alone is not enough). */
const cp = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');

async function launch(chromeBin) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cho-cdp-'));
  const proc = cp.spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--remote-debugging-port=0',
    '--user-data-dir=' + dir, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 100));
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const pageT = targets.find((x) => x.type === 'page');
  const ws = new WebSocket(pageT.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); } };
  const send = (method, params) => new Promise((r, j) => { const i = ++id; pending.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
  async function open(url, readyExpr, timeoutMs) {
    for (let attempt = 0; attempt < 2; attempt++) {
      await send('Page.navigate', { url: 'about:blank' });
      for (let i = 0; i < 50 && (await evaluate('location.href').catch(() => '')) !== 'about:blank'; i++) await new Promise((r) => setTimeout(r, 50));
      await send('Page.navigate', { url });
      const t0 = Date.now();
      while (Date.now() - t0 < (timeoutMs || 20000)) { if (await evaluate(readyExpr).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 100)); }
    }
    throw new Error('timeout waiting for ' + readyExpr + ' on ' + url);
  }
  async function screenshot(file) { const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); }
  async function close() { try { ws.close(); } catch (e) {} proc.kill('SIGKILL'); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
  return { send, evaluate, open, screenshot, close };
}
module.exports = { launch };
