// Runs against `npm run dev:emu` and the emulators. Pass a folder for screenshots.
import puppeteer from 'puppeteer-core';
const out = process.argv[2], URL0 = 'http://localhost:5199/';
const br = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--lang=en-IN'] });
const errors = []; let fails = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
const person = async (w, h) => { const c = await br.createBrowserContext(); const p = await c.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 }); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.setDefaultTimeout(8000); return p; };
const click = async (p, t, root = '') => { const h = await p.waitForSelector(`${root} ::-p-xpath(.//*[self::button or self::a][normalize-space(.)="${t}"])`.trim()); await h.evaluate(e => e.click()); };
const fill = async (p, label, v, n = 0) => p.evaluate((label, v, n) => {
  const root = document.querySelector('dialog') ?? document; const f = [...root.querySelectorAll('.field')].filter(x => x.querySelector('span')?.textContent.trim().startsWith(label))[n];
  const el = f.querySelector('input,select'); let val = v;
  if (el.tagName === 'SELECT') { const o = [...el.options].find(o => o.text.startsWith(v)); if (!o) throw Error('no option ' + v); val = o.value; }
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}, label, v, n);
const has = async (p, t) => { try { await p.waitForFunction(t => document.body.innerText.includes(t), { timeout: 5000 }, t); return true; } catch { return false; } };
const go = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await new Promise(r => setTimeout(r, 200)); };
const shot = (p, n) => out && p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
const wide = async (p, n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll: ${n}`);
const save = async (p, b = 'SAVE ENTRY') => { await click(p, b, 'dialog'); await p.waitForFunction(() => !document.querySelector('dialog')); };
try {
  const a = await person(1360, 900); await a.goto(URL0);
  await a.waitForSelector('form'); await shot(a, '01-signin');
  await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', `a${Date.now()}@example.com`); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await click(a, 'START OUR BOOK');
  await fill(a, 'YOUR NAME', 'rahul'); await fill(a, "YOUR WIFE'S NAME", ' asha '); await fill(a, 'OPENING BALANCES', '2026-12-01');
  await fill(a, 'BALANCE', '150000', 0); await fill(a, 'BALANCE', '80000', 1); await fill(a, 'BALANCE', '20000', 2);
  await fill(a, 'OWED NOW', '12000', 0); await fill(a, 'LIMIT', '200000', 0); await fill(a, 'STATEMENT DAY', '15', 0); await fill(a, 'DUE DAY', '5', 0);
  await fill(a, 'VALUE NOW', '300000', 0); await fill(a, 'PUT IN SO FAR', '250000', 0);
  await fill(a, 'RAHUL · ARRIVES', '90000'); await fill(a, 'ASHA · ARRIVES', '70000');
  await shot(a, '02-setup'); await click(a, 'OPEN THE BOOK');
  ok(await has(a, 'HELLO, RAHUL'), 'book opens'); ok(await has(a, '₹5,38,000'), 'net worth = opening balances');
  const spend = async (p, amt, to, cat, from, date) => { await click(p, 'NEW ENTRY'); await p.waitForSelector('dialog'); await fill(p, 'AMOUNT', amt); await fill(p, 'PAID FROM', from); await fill(p, 'PAID TO', to); await fill(p, 'CATEGORY', cat); await fill(p, 'DATE', date); };
  await spend(a, '1200+300.50', 'big  bazaar', 'GROCERIES', 'CREDIT CARD 1', '2026-12-10'); await shot(a, '03-entry'); await save(a);
  await spend(a, '2500', 'indian oil', 'FUEL', 'CREDIT CARD 1', '2026-12-20'); await save(a);
  await spend(a, '18000', 'landlord', 'RENT', 'BANK ACCOUNT 1', '2026-12-05'); await save(a);
  ok(await has(a, 'BIG BAZAAR'), 'text stored in capitals'); ok(await has(a, '₹13,500.50'), 'card bill due = opening + pre-statement spend');
  await go(a, 'accounts?id='); await click(a, 'ADD ACCOUNT'); await click(a, 'LOAN', 'dialog'); await fill(a, 'NAME', 'home loan'); await fill(a, 'AMOUNT OWED', '1200000'); await fill(a, 'OPENING DATE', '2026-12-01'); await fill(a, 'INTEREST', '9'); await save(a, 'SAVE ACCOUNT');
  await go(a, 'monthly'); await click(a, 'ADD'); await click(a, 'LOAN EMI', 'dialog'); await fill(a, 'NAME', 'home loan emi'); await fill(a, 'AMOUNT', '25000'); await fill(a, 'USUALLY', 'BANK ACCOUNT 1'); await fill(a, 'LOAN', 'HOME LOAN'); await fill(a, 'DAY', '5'); await save(a, 'SAVE');
  ok(await has(a, '18 DAYS LATE'), 'unpaid EMI shows late'); await click(a, 'PAID'); await a.waitForSelector('dialog'); await fill(a, 'PAID FROM', 'BANK ACCOUNT 2'); await save(a);
  ok(await has(a, 'DONE 05 DEC · BANK ACCOUNT 2'), 'EMI paid from the other account'); await shot(a, '04-monthly');
  await go(a, 'accounts'); ok(await has(a, '₹11,84,000'), 'loan falls by principal only'); ok(await has(a, '₹55,000'), 'other bank falls by the full EMI'); await shot(a, '05-accounts');
  await go(a, 'home'); await click(a, 'PAY'); await a.waitForSelector('dialog'); await fill(a, 'FROM', 'BANK ACCOUNT 1'); await save(a);
  ok(await has(a, '₹47,001'), 'card payment is not spending');
  await go(a, 'targets'); await click(a, 'ADD'); await fill(a, 'FOR', 'ALL SPENDING'); await fill(a, 'SPEND NO MORE', '60000'); await save(a, 'SAVE TARGET');
  ok(await has(a, '₹47,001 OF ₹60,000'), 'target progress'); await shot(a, '06-targets');
  await go(a, 'reports'); ok(await has(a, 'APR 2026 – MAR 2027'), 'report year'); await shot(a, '07-reports');
  await go(a, 'settings'); await click(a, 'INVITE ASHA'); await a.waitForSelector('input[readonly]'); const link = await a.$eval('input[readonly]', e => e.value); await shot(a, '08-settings');
  const b = await person(390, 844); await b.goto(link); await b.waitForSelector('form'); await shot(b, '09-phone-invite');
  await fill(b, 'EMAIL', `b${Date.now()}@example.com`); await fill(b, 'PASSWORD', 'test-pass-2'); await click(b, 'CREATE LOGIN'); await click(b, 'JOIN');
  ok(await has(b, 'HELLO, ASHA'), 'wife joins with the link'); ok(await has(b, 'BIG BAZAAR'), 'and sees the same entries'); ok(!b.url().includes('join='), 'code leaves the address bar');
  await b.evaluate(() => document.querySelector('.fab').click()); await b.waitForSelector('dialog'); await fill(b, 'AMOUNT', '450'); await fill(b, 'PAID FROM', 'BANK ACCOUNT 2'); await fill(b, 'PAID TO', 'dairy'); await fill(b, 'CATEGORY', 'MILK'); await b.screenshot({ path: `${out}/10-phone-entry.png` }); await save(b);
  await go(a, 'entries'); ok(await has(a, 'DAIRY'), 'her entry reaches his screen live'); await shot(a, '11-entries');
  await a.evaluate(() => [...document.querySelectorAll('button.line')].find(x => x.innerText.includes('DAIRY')).click()); await a.waitForSelector('dialog'); await fill(a, 'DATE', '2026-11-28'); await save(a, 'SAVE CHANGES');
  await b.waitForFunction(() => !document.querySelector('.toast')); await go(b, 'entries?m=2026-12'); ok(!(await b.evaluate(() => document.querySelector('.panel').innerText.includes('DAIRY'))), 'moving an entry leaves no duplicate'); await go(b, 'entries?m=2026-11'); ok(await has(b, 'DAIRY'), 'and lands in its new month');
  await b.evaluate(() => [...document.querySelectorAll('button.line')].find(x => x.innerText.includes('DAIRY')).click()); await b.waitForSelector('dialog'); await save(b, 'DELETE'); await click(b, 'UNDO'); ok(await has(b, 'DAIRY'), 'delete can be undone');
  for (const h of ['home', 'entries', 'accounts', 'monthly', 'targets', 'reports', 'settings']) { await go(b, h); await wide(b, 'phone ' + h); if (['home', 'accounts', 'monthly'].includes(h)) await shot(b, '12-phone-' + h); }
  await a.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]); await go(a, 'home'); await wide(a, 'desktop'); await a.evaluate(() => document.querySelectorAll('.slot')[5].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))); await shot(a, '13-dark-home');
  await a.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]); await shot(a, '14-home');
  await a.reload(); ok(await has(a, 'HELLO, RAHUL'), 'stays signed in after reload');
} catch (e) { fails++; console.log('FAIL stopped:', e.message.slice(0, 300)); for (const c of br.browserContexts()) for (const p of await c.pages()) if (p.url().includes('5199')) { console.log((await p.evaluate(() => document.body.innerText)).slice(0, 500)); } }
if (errors.length) { fails++; console.log('PAGE ERRORS', [...new Set(errors)].slice(0, 6)); }
await br.close(); process.exit(fails ? 1 : 0);
