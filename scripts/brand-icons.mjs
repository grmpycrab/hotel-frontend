// Generates the favicons and the default link-preview image from the brand
// SVGs in public/assets/brand/. No dependencies: renders with a local Chrome
// over the DevTools protocol. Run from hotel-frontend/ after a brand change:
//
//   node scripts/brand-icons.mjs        (CHROME=path overrides Chrome's location)
//
// Writes to public/:
//   favicon.svg                 the mark (innora-mark.svg)
//   favicon-16.png              the dedicated 16px drawing (innora-mark-16.svg)
//   favicon-32.png, favicon-48.png
//   favicon.ico                 16 + 32 + 48 (PNG entries)
//   apple-touch-icon.png        180, the mark on a full navy square (iOS rounds it)
//   assets/brand/og-default.png 1200x630, the lockup centred on navy
//   assets/brand/innora-lockup-on-dark.svg, innora-mark-on-dark.svg
//                               the sidebar's lockup and tile (the sidebar is dark in
//                               both modes), drawn from src/app/shared/brand/brand-geometry.ts
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LOCKUP, SYMBOL, WORDMARK } from '../src/app/shared/brand/brand-geometry.ts';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PUB = join(import.meta.dirname, '..', 'public');
const BRAND = join(PUB, 'assets', 'brand');
const svg = (name) => readFileSync(join(BRAND, name), 'utf8');
const dataUri = (s) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');

// ---- static SVGs from the shared geometry (no browser needed)
const NAVY = '#0F172A', INDIGO = '#4F46E5', INDIGO_LIGHT = '#818CF8', WHITE = '#FFFFFF';
const shape = (s, ink, dot) => {
  const color = s.role === 'ink' ? ink : dot;
  const paint = s.stroke ? `fill="none" stroke="${color}" stroke-width="${s.stroke}"${s.round ? ' stroke-linecap="round"' : ''}` : `fill="${color}"`;
  const t = s.transform ? ` transform="${s.transform}"` : '';
  if (s.el === 'path') return `<path d="${s.d}" ${paint}${t}/>`;
  if (s.el === 'circle') return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" ${paint}${t}/>`;
  return `<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}"${s.rx ? ` rx="${s.rx}"` : ''} ${paint}${t}/>`;
};
const glyph = (g, ink, dot, tile, box) => {
  const inner = (tile ? `<rect width="100%" height="100%" rx="${g.tileRadius}" fill="${tile}"/>` : '') + g.shapes.map((s) => shape(s, ink, dot)).join('');
  return box ? `<svg x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" viewBox="${g.viewBox}">${inner}</svg>` : inner;
};
const r = (n) => Math.round(n * 1000) / 1000;
const vb = LOCKUP.viewBox;
// on dark: white tile, navy symbol, indigo dot; white wordmark, light indigo dot
writeFileSync(join(BRAND, 'innora-lockup-on-dark.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(vb.x)} ${r(vb.y)} ${r(vb.width)} ${r(vb.height)}">` +
  glyph(SYMBOL, NAVY, INDIGO, WHITE, { x: r(LOCKUP.tile.x), y: r(LOCKUP.tile.y), width: r(LOCKUP.tile.size), height: r(LOCKUP.tile.size) }) +
  glyph(WORDMARK, WHITE, INDIGO_LIGHT, null, LOCKUP.wordmark) + '</svg>\n');
writeFileSync(join(BRAND, 'innora-mark-on-dark.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SYMBOL.viewBox}">${glyph(SYMBOL, NAVY, INDIGO, WHITE)}</svg>\n`);

const profile = mkdtempSync(join(tmpdir(), 'brand-icons-'));
const port = 9350;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { await sleep(200); }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

/** Renders an HTML body at w x h (transparent background) to PNG bytes. */
async function render(w, h, body) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const html = `<!doctype html><html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;background:transparent">${body}</body></html>`;
  await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
  await sleep(500);
  const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  return Buffer.from(r.result.data, 'base64');
}
const img = (src, w, h, style = '') => `<img src="${src}" width="${w}" height="${h}" style="display:block;${style}">`;

try {
  await send('Page.enable');
  const mark = dataUri(svg('innora-mark.svg'));
  const mark16 = dataUri(svg('innora-mark-16.svg'));

  copyFileSync(join(BRAND, 'innora-mark.svg'), join(PUB, 'favicon.svg'));
  const pngs = {
    16: await render(16, 16, img(mark16, 16, 16)),
    32: await render(32, 32, img(mark, 32, 32)),
    48: await render(48, 48, img(mark, 48, 48)),
  };
  for (const [s, png] of Object.entries(pngs)) writeFileSync(join(PUB, `favicon-${s}.png`), png);

  // ICO with PNG entries: 6-byte header, a 16-byte entry per image, then the images
  const list = Object.entries(pngs).map(([s, png]) => [Number(s), png]);
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(list.length, 4);
  let offset = 6 + 16 * list.length;
  const entries = list.map(([s, png]) => {
    const e = Buffer.alloc(16);
    e[0] = s;
    e[1] = s;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    return e;
  });
  writeFileSync(join(PUB, 'favicon.ico'), Buffer.concat([head, ...entries, ...list.map(([, p]) => p)]));

  // iOS draws its own rounded corners: a full navy square, symbol centred
  const symbolWhite = dataUri(svg('innora-mark.svg').replace(/<rect[^>]*\/>/, ''));
  writeFileSync(join(PUB, 'apple-touch-icon.png'),
    await render(180, 180, `<div style="width:180px;height:180px;background:#0F172A">${img(symbolWhite, 180, 180)}</div>`));

  // link preview: the lockup (tile + white wordmark) centred on navy
  const wordWhite = dataUri(svg('innora-wordmark-white.svg'));
  writeFileSync(join(BRAND, 'og-default.png'), await render(1200, 630, `
    <div style="width:1200px;height:630px;background:#0F172A;display:flex;align-items:center;justify-content:center;gap:40px">
      ${img(mark, 168, 168, 'box-shadow:0 0 0 2px #1E293B;border-radius:38px')}
      ${img(wordWhite, 539, 140)}
    </div>`));
  console.log('brand icons written to public/');
} finally {
  chrome.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold it */ }
}
process.exit(0);
