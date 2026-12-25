// The built files, which the other browser tests do not use. Run after `npm run build`.
import { preview } from 'vite'; import { finish, ok, person } from './browser.mjs';
const s = await preview({ preview: { port: 5198, strictPort: true }, logLevel: 'error' });
try {
  const p = await person(390, 844); await p.goto('http://localhost:5198/'); await p.waitForSelector('h1'); await p.evaluate(() => document.fonts.ready);
  const f = await p.evaluate(() => ({ ...Object.fromEntries(['fontFamily', 'fontSize', 'fontWeight'].map(k => [k, getComputedStyle(document.body)[k]])), loaded: [...document.fonts].some(x => x.status === 'loaded') }));
  ok(f.fontFamily.includes('Archivo') && f.fontSize === '14px' && f.fontWeight === '450' && f.loaded, 'the app font is used: ' + JSON.stringify(f));
  await finish();
} catch (e) { await finish(e); }
