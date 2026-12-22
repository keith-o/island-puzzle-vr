// Headless Chrome against the dev server, over the DevTools protocol. Loads a page, waits for `window.__ready`, runs an
// optional script in it, and saves screenshots.
//   node tools/shot.mjs "/?view=heap" out.png ["js to run first"]
// Set SITE to look at a published copy instead: SITE=https://name.github.io/repo node tools/shot.mjs ...
// NOWAIT=1 runs the script without waiting for the game to be up, for looking at one module by itself.
// The script may be async, and may call `await shot('name.png')` for pictures along the way.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [path = '/', outFile = 'shot.png', code = ''] = process.argv.slice(2);
const script = existsSync(code) ? readFileSync(code, 'utf8') : code;
const PORT = 9400 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'island-shot-'));
const [w, h] = (process.env.SIZE ?? '1280x800').split('x');
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, '--ignore-certificate-errors',
  '--use-angle=metal', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h}`, 'about:blank',
], { stdio: 'ignore' });

let ws, nextId = 1;
const pending = new Map();
const send = (method, params = {}) => new Promise((r) => { const id = nextId++; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const save = async (file) => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(file, Buffer.from(s.result.data, 'base64'));
  console.log('saved', file);
};
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result?.exceptionDetails) console.log('[exception]', r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
let failed = false;
try {
  let url;
  for (let i = 0; i < 80 && !url; i++) {
    await new Promise((r) => setTimeout(r, 100));
    url = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')?.webSocketDebuggerUrl).catch(() => null);
  }
  ws = new WebSocket(url);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  ws.addEventListener('message', async (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id) return pending.get(m.id)?.(m), pending.delete(m.id);
    if (m.method === 'Runtime.consoleAPICalled') console.log(`[${m.params.type}]`, m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    if (m.method === 'Runtime.exceptionThrown') console.log('[exception]', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.bindingCalled') { await save(m.params.payload); void run('window.__shotDone()'); }
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Runtime.addBinding', { name: '__shot' });
  await send('Page.navigate', { url: `${process.env.SITE ?? 'https://localhost:5190'}${path}` });
  let ready = false;
  for (let i = 0; i < (process.env.NOWAIT ? 5 : 300) && !ready; i++) { await new Promise((r) => setTimeout(r, 100)); ready = await run('!!window.__ready'); }
  if (!ready) { console.log('never became ready'); failed = true; }
  if (script) {
    const v = await run(`(async () => { const shot = (f) => new Promise((r) => { window.__shotDone = r; window.__shot(f); }); ${script} })()`);
    if (v !== undefined) console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 1));
  }
  await new Promise((r) => setTimeout(r, 400));
  await save(outFile);
} finally {
  ws?.close();
  const gone = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await gone;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(failed ? 1 : 0);
