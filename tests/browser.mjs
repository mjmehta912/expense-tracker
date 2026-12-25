import puppeteer from 'puppeteer-core';
export const out = process.argv[2], URL0 = 'http://localhost:5199/';
export const br = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, protocolTimeout: 30000, args: ['--lang=en-IN'] });
export const errors = []; const bad = { n: 0 };
export const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad.n++; };
export const person = async (w, h) => { const c = await br.createBrowserContext(); const p = await c.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 }); p.on('response', async r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.request().method(), r.url().slice(0, 220), (await r.text().catch(() => '')).slice(0, 160)); }); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.setDefaultTimeout(8000); return p; };
export const click = async (p, t, root = '') => { const h = await p.waitForSelector(`${root} ::-p-xpath(.//*[self::button or self::a][normalize-space(.)="${t}"])`.trim()); await h.evaluate(e => e.click()); };
export const fill = async (p, label, v, n = 0) => { await p.waitForFunction((l, n) => [...(document.querySelector('dialog') ?? document).querySelectorAll('.field')].filter(x => x.querySelector('span')?.textContent.trim().startsWith(l)).length > n, {}, label, n); return p.evaluate((label, v, n) => {
  const root = document.querySelector('dialog') ?? document; const f = [...root.querySelectorAll('.field')].filter(x => x.querySelector('span')?.textContent.trim().startsWith(label))[n];
  const el = f.querySelector('input,select'); let val = v;
  if (el.tagName === 'SELECT') { const o = [...el.options].find(o => o.text.startsWith(v)); if (!o) throw Error('no option ' + v); val = o.value; }
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}, label, v, n); };
export const has = async (p, t) => { try { await p.waitForFunction(t => document.body.innerText.includes(t), { timeout: 5000 }, t); return true; } catch { return false; } };
export const go = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await new Promise(r => setTimeout(r, 200)); };
export const shot = (p, n) => out && p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
export const wide = async (p, n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll: ${n}`);
export const save = async (p, b = 'SAVE ENTRY') => { await click(p, b, 'dialog'); await p.waitForFunction(() => !document.querySelector('dialog')); };
/** Prints page errors, closes the browser and exits. */
export const finish = async e => {
  if (e) { bad.n++; console.log('FAIL stopped:', e.message.slice(0, 300)); for (const c of br.browserContexts()) for (const p of await c.pages()) if (p.url().includes('5199')) { console.log((await p.evaluate(() => document.body.innerText)).slice(0, 500)); } }
  if (errors.length) { bad.n++; console.log('PAGE ERRORS', [...new Set(errors)].slice(0, 6)); }
  await br.close(); process.exit(bad.n ? 1 : 0);
};
