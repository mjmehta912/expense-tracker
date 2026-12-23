// Runs against `npm run dev:emu` and the emulators. Pass a folder for screenshots.
import puppeteer from 'puppeteer-core';
const out = process.argv[2], URL0 = 'http://localhost:5199/';
const br = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--lang=en-IN'] });
const errors = []; let fails = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
const person = async (w, h) => { const c = await br.createBrowserContext(); const p = await c.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 }); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.setDefaultTimeout(8000); return p; };
const click = async (p, t, root = '') => { const h = await p.waitForSelector(`${root} ::-p-xpath(.//*[self::button or self::a][normalize-space(.)="${t}"])`.trim()); await h.evaluate(e => e.click()); };
const fill = async (p, label, v, n = 0) => { await p.waitForFunction((l, n) => [...(document.querySelector('dialog') ?? document).querySelectorAll('.field')].filter(x => x.querySelector('span')?.textContent.trim().startsWith(l)).length > n, {}, label, n); return p.evaluate((label, v, n) => {
  const root = document.querySelector('dialog') ?? document; const f = [...root.querySelectorAll('.field')].filter(x => x.querySelector('span')?.textContent.trim().startsWith(label))[n];
  const el = f.querySelector('input,select'); let val = v;
  if (el.tagName === 'SELECT') { const o = [...el.options].find(o => o.text.startsWith(v)); if (!o) throw Error('no option ' + v); val = o.value; }
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}, label, v, n); };
const has = async (p, t) => { try { await p.waitForFunction(t => document.body.innerText.includes(t), { timeout: 5000 }, t); return true; } catch { return false; } };
const go = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await new Promise(r => setTimeout(r, 200)); };
const shot = (p, n) => out && p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
const wide = async (p, n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll: ${n}`);
const save = async (p, b = 'SAVE ENTRY') => { await click(p, b, 'dialog'); await p.waitForFunction(() => !document.querySelector('dialog')); };
try {
  const a = await person(1360, 900); await a.goto(URL0); await a.waitForSelector('form');
  await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', `a${Date.now()}@example.com`); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await fill(a, 'WIFE OR PARTNER', ' asha '); await shot(a, '02-setup'); await click(a, 'OPEN THE BOOK');
  ok(await has(a, 'ADD YOUR FIRST ACCOUNT'), 'book starts with no accounts'); await shot(a, '03-empty');
  const acct = async (name, type, open, more = {}) => { await go(a, 'accounts'); await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', name); await fill(a, 'TYPE', type); await fill(a, { LOAN: 'AMOUNT OWED', 'CREDIT CARD': 'AMOUNT OWED', STOCKS: 'AMOUNT ALREADY', 'MUTUAL FUND': 'AMOUNT ALREADY' }[type] ?? 'STARTING BALANCE', open); for (const [k, v] of Object.entries(more)) await fill(a, k, v); if (type === 'STOCKS') await shot(a, '04-account-form'); await save(a, 'SAVE ACCOUNT'); };
  await acct('my sbi', 'BANK', '150000'); await acct('her hdfc', 'BANK', '80000'); await acct('icici card', 'CREDIT CARD', '12000', { 'CREDIT LIMIT': '200000', 'STATEMENT DAY': '15', 'PAYMENT DUE': '5' }); await acct('kotak neo', 'STOCKS', '250000', { 'CURRENT VALUE': '300000' }); await acct('home loan', 'LOAN', '1200000', { INTEREST: '9' });
  ok(await has(a, 'GAIN ₹50,000 (20.0%)'), 'own accounts, with gain worked out'); await go(a, 'home'); ok(await has(a, '−₹6,82,000'), 'net worth');
  const D = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  await click(a, 'NEW ENTRY'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '1200+300.50'); await fill(a, 'ACCOUNT', 'ICICI CARD'); await fill(a, 'PAID TO', 'big  bazaar'); await fill(a, 'CATEGORY', 'kitchen stuff'); await fill(a, 'DATE', D(3)); await shot(a, '05-entry');
  await click(a, 'SAVE & ADD ANOTHER', 'dialog'); await a.waitForFunction(() => document.querySelector('.bigamt input')?.value === ''); await fill(a, 'AMOUNT', '18000'); await fill(a, 'ACCOUNT', 'MY SBI'); await fill(a, 'CATEGORY', 'rent'); await save(a, 'SAVE');
  await click(a, 'NEW ENTRY'); await click(a, 'INCOMING', 'dialog'); await fill(a, 'AMOUNT', '90000'); await fill(a, 'ACCOUNT', 'MY SBI'); await fill(a, 'CATEGORY', 'SALARY'); await save(a, 'SAVE');
  await click(a, 'NEW ENTRY'); await click(a, 'TRANSFER', 'dialog'); await fill(a, 'AMOUNT', '10000'); await fill(a, 'FROM', 'MY SBI'); await fill(a, 'TO', 'KOTAK NEO'); await save(a, 'SAVE');
  ok(await has(a, 'KITCHEN STUFF'), 'typed category is created, in capitals'); ok(await has(a, '78.3%'), 'savings rate leaves transfers out');
  const row = n => a.evaluate(n => [...document.querySelectorAll('.stack tbody tr')].find(r => r.innerText.includes(n)).innerText.replace(/\s+/g, ' '), n);
  ok((await row('MY SBI')).includes('₹1,50,000 ₹90,000 ₹28,000 ₹2,12,000 ₹2,12,000'), 'opening, incoming, outgoing, closing: ' + await row('MY SBI')); ok((await row('KOTAK')).includes('₹2,50,000 ₹10,000 ₹0 ₹2,60,000 ₹3,10,000'), 'investment row');
  await go(a, 'monthly'); await click(a, 'ADD'); await click(a, 'LOAN EMI', 'dialog'); await fill(a, 'NAME', 'home loan emi'); await fill(a, 'AMOUNT', '25000'); await fill(a, 'USUALLY', 'MY SBI'); await fill(a, 'LOAN', 'HOME LOAN'); await fill(a, 'DAY', '1'); await save(a, 'SAVE');
  await click(a, 'PAID'); await a.waitForSelector('dialog'); await fill(a, 'PAID FROM', 'HER HDFC'); await save(a, 'SAVE'); ok(await has(a, '· HER HDFC'), 'EMI paid from the other account');
  await go(a, 'accounts'); ok(await has(a, '₹11,84,000'), 'loan falls by principal only'); await shot(a, '06-accounts');
  await go(a, 'settings'); await click(a, 'INVITE ASHA'); await a.waitForSelector('input[readonly]'); const link = await a.$eval('input[readonly]', e => e.value);
  const b = await person(390, 844); await b.goto(link); await b.waitForSelector('form'); await fill(b, 'EMAIL', `b${Date.now()}@example.com`); await fill(b, 'PASSWORD', 'test-pass-2'); await click(b, 'CREATE LOGIN'); await click(b, 'JOIN');
  ok(await has(b, 'BIG BAZAAR'), 'wife joins and sees the same book');
  await b.evaluate(() => document.querySelector('.fab').click()); await b.waitForSelector('dialog'); await fill(b, 'AMOUNT', '450'); await fill(b, 'ACCOUNT', 'HER HDFC'); await fill(b, 'PAID TO', 'dairy'); await new Promise(r => setTimeout(r, 300)); await b.screenshot({ path: `${out}/07-phone-entry.png` }); await save(b, 'SAVE');
  await go(a, 'entries'); ok(await has(a, 'DAIRY'), 'her entry reaches his screen live'); await shot(a, '08-entries');
  await a.evaluate(() => [...document.querySelectorAll('button.line')].find(x => x.innerText.includes('DAIRY')).click()); await a.waitForSelector('dialog'); await fill(a, 'DATE', D(60)); await save(a, 'SAVE CHANGES'); await fill(a, 'FROM', D(20)); ok(await a.evaluate(() => !document.querySelector('.panel').innerText.includes('DAIRY')), 'date filter, and no copy left behind');
  await go(b, 'entries'); await b.evaluate(() => [...document.querySelectorAll('button.line')].find(x => x.innerText.includes('DAIRY')).click()); await b.waitForSelector('dialog'); await save(b, 'DELETE'); await click(b, 'UNDO'); ok(await has(b, 'DAIRY'), 'delete can be undone');
  await a.evaluateHandle(() => 0); await go(a, 'accounts'); await a.evaluate(() => [...document.querySelectorAll('.acc')].find(x => x.innerText.includes('KOTAK NEO')).querySelector('.acc-acts button:last-child').click()); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', 'zerodha'); await fill(a, 'CURRENT VALUE', '320000'); await save(a, 'SAVE ACCOUNT'); ok(await has(a, 'ZERODHA') && await has(a, 'GAIN ₹60,000'), 'rename and update value');
  await a.evaluate(() => [...document.querySelectorAll('.acc')].find(x => x.innerText.includes('ZERODHA')).querySelector('.acc-acts button:last-child').click()); await click(a, 'DELETE', 'dialog'); await save(a, 'DELETE ACCOUNT'); await b.waitForFunction(() => !document.querySelector('dialog'));
  await go(b, 'accounts'); ok(await b.evaluate(() => !document.querySelector('main').innerText.includes('ZERODHA')), 'account with entries can be deleted, on both screens'); ok(await has(b, '₹2,12,000'), 'and the bank balance stays the same');
  for (const h of ['home', 'entries', 'accounts', 'monthly', 'targets', 'reports', 'settings']) { await go(b, h); await wide(b, 'phone ' + h); if (['home', 'accounts'].includes(h)) await shot(b, '09-phone-' + h); }
  await a.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]); await go(a, 'home'); await wide(a, 'desktop'); await shot(a, '10-home'); await a.reload(); ok(await has(a, 'TOTAL NET WORTH'), 'stays signed in after reload');
} catch (e) { fails++; console.log('FAIL stopped:', e.message.slice(0, 300)); for (const c of br.browserContexts()) for (const p of await c.pages()) if (p.url().includes('5199')) { console.log((await p.evaluate(() => document.body.innerText)).slice(0, 500)); } }
if (errors.length) { fails++; console.log('PAGE ERRORS', [...new Set(errors)].slice(0, 6)); }
await br.close(); process.exit(fails ? 1 : 0);
