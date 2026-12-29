// Fund list in the browser, with a stand-in for the price service. Run like e2e.mjs.
import { click, errors, fill, finish, go, has, ok, person, save, shot, URL0, wide } from './browser.mjs';
let nav = '100.00000', date = '21-12-2026', down = false; errors.splice(0, errors.length, ...errors.filter(e => !e.includes('503')));
const L = [{ schemeCode: 11, schemeName: 'Test Flexi Cap Fund - Regular Plan - Growth' }, { schemeCode: 12, schemeName: 'Test Flexi Cap Fund - Direct Plan - Growth' }];
const fake = async p => { const c = await p.createCDPSession(); await c.send('Fetch.enable', { patterns: [{ urlPattern: 'https://api.mfapi.in/*' }, { urlPattern: 'https://raw.githubusercontent.com/*' }] });
  c.on('Fetch.requestPaused', e => { const body = e.request.url.includes('/search') ? L : { data: [{ date, nav }] };
    c.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: down ? 503 : 200, responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }, { name: 'content-type', value: 'application/json' }], body: Buffer.from(JSON.stringify(body)).toString('base64') }).catch(() => {}); }); };
try {
  const a = await person(1360, 900); await fake(a); await a.goto(URL0); await a.waitForSelector('form');
  await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', `f${Date.now()}@example.com`); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await fill(a, 'WIFE OR PARTNER', 'asha'); await click(a, 'OPEN THE BOOK'); await has(a, 'ADD YOUR FIRST ACCOUNT');
  const acct = async (name, type, label, v, more = {}) => { await go(a, 'accounts'); await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', name); await fill(a, 'TYPE', type); await fill(a, label, v); for (const [k, x] of Object.entries(more)) await fill(a, k, x); await save(a, 'SAVE ACCOUNT'); };
  await acct('my bank', 'BANK', 'STARTING', '50000'); await acct('mf test', 'MUTUAL FUND', 'AMOUNT ALREADY', '90000', { 'CURRENT VALUE': '95000' });
  const open = async () => { await go(a, 'accounts'); await a.evaluate(() => [...document.querySelectorAll('.acc-main')].find(x => x.innerText.includes('MF TEST')).click()); await a.waitForSelector('.acc-top'); };
  const pick = async n => { await click(a, 'ADD FUND'); await a.waitForSelector('dialog'); await fill(a, 'SEARCH', 'test flexi'); await a.waitForSelector('.results'); if (n === 1) await shot(a, '13-fund-search'); await a.evaluate(n => document.querySelectorAll('.results button')[n].click(), n); };
  await open(); ok(await has(a, '₹95,000'), 'before listing funds the typed total stands');
  await pick(1); await fill(a, 'UNITS YOU HOLD', '500.5'); await fill(a, 'AMOUNT INVESTED', '40000'); ok(await has(a, 'WORTH ₹50,050'), 'value shown while typing'); await shot(a, '14-fund-form'); await save(a, 'SAVE FUND');
  await pick(0); await fill(a, 'UNITS YOU HOLD', '100'); await fill(a, 'AMOUNT INVESTED', '12000'); await save(a, 'SAVE FUND');
  const top = () => a.$eval('.acc-top strong', e => e.innerText), until = async v => a.waitForFunction(v => document.querySelector('.acc-top strong')?.innerText === v, { timeout: 5000 }, v).then(() => true, () => false);
  ok(await until('₹60,050'), 'fund list replaces the total: ' + await top());
  nav = '110.00000'; date = '22-12-2026'; await click(a, 'UPDATE PRICES'); ok(await until('₹66,055'), 'a new NAV moves the value: ' + await top());
  down = true; await click(a, 'UPDATE PRICES'); ok(await has(a, 'LAST KNOWN PRICES ARE KEPT') && await until('₹66,055'), 'price service down keeps the value'); down = false; errors.splice(0, errors.length, ...errors.filter(e => !e.includes('503')));
  await click(a, 'INVEST MORE'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '11000'); await fill(a, 'FROM', 'MY BANK'); await fill(a, 'FUND', 'TEST FLEXI CAP FUND - DIRECT'); ok(await has(a, 'ABOUT 99.995 FOR NOW'), 'units worked out from the amount, less stamp duty'); await fill(a, 'UNITS BOUGHT', '100'); await shot(a, '15-sip'); await save(a, 'SAVE');
  ok(await until('₹77,055') && await has(a, '600.5'), 'SIP adds units and value: ' + await top());
  await click(a, 'INVEST MORE'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '1000'); await fill(a, 'FROM', 'MY BANK'); await save(a, 'SAVE'); ok(await until('₹78,055') && await has(a, 'NOT LINKED TO A FUND YET'), 'money without a fund is still counted');
  await wide(a, 'funds desktop'); await shot(a, '16-funds');
  await click(a, 'EDIT OR DELETE'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', 'mf renamed'); await save(a, 'SAVE ACCOUNT'); ok(await has(a, 'MF RENAMED') && await until('₹78,055'), 'renaming the account keeps its funds');
  await a.evaluate(() => document.querySelector('.funds th button').click()); await a.waitForSelector('dialog'); ok(await a.$$eval('dialog input', l => l[0].value) === '600.5', 'editing shows units with the SIP included'); await fill(a, 'UNITS YOU HOLD', '600'); await save(a, 'SAVE FUND'); ok(await until('₹78,000'), 'units corrected: ' + await top());
  await a.evaluate(() => document.querySelector('.funds th button').click()); await a.waitForSelector('dialog'); await save(a, 'REMOVE'); await until('₹12,000'); await click(a, 'UNDO'); ok(await until('₹78,000'), 'removing a fund can be undone');
  await go(a, 'home'); ok(await has(a, '₹1,16,000'), 'dashboard assets: bank 38,000 + funds 78,000');
  await go(a, 'accounts'); await a.evaluate(() => [...document.querySelectorAll('.acc')].find(x => x.innerText.includes('MY BANK')).querySelector('.acc-acts button:last-child').click()); await a.waitForSelector('dialog'); await fill(a, 'MINIMUM BALANCE', '10000'); await save(a, 'SAVE ACCOUNT'); ok(await has(a, 'USABLE ₹28,000') && await has(a, '₹38,000'), 'usable shown beside the real balance'); await shot(a, '40-usable');
  await click(a, 'NEW ENTRY'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT', 'MY BANK'); await fill(a, 'AMOUNT', '28000'); ok(await has(a, 'USABLE ₹28,000'), 'entry shows what is usable'); await fill(a, 'AMOUNT', '28500'); ok(await has(a, 'GOES ₹500 BELOW THE MINIMUM BALANCE'), 'and warns when going under'); await new Promise(r => setTimeout(r, 300)); await shot(a, '41-warning'); await a.evaluate(() => document.querySelector('dialog [aria-label=CLOSE]').click());
  await go(a, 'home'); ok(await has(a, 'USABLE') && await has(a, '₹1,16,000'), 'net worth keeps the full balance'); await shot(a, '42-home'); await go(a, 'accounts'); await a.evaluate(() => [...document.querySelectorAll('.acc-main')].find(x => x.innerText.includes('MF RENAMED')).click()); await a.waitForSelector('.funds'); await go(a, 'home');
  await a.setViewport({ width: 390, height: 844 }); await a.evaluate(() => history.back()); await a.waitForSelector('.funds'); await wide(a, 'funds phone'); await shot(a, '17-phone-funds');
  await finish();
} catch (e) { await finish(e); }
