// Share list, and SIP units that set themselves right. Run like e2e.mjs.
import { click, fill, finish, go, has, ok, person, save, shot, URL0, wide } from './browser.mjs';
const D = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, dmy = s => s.split('-').reverse().join('-');
let price = 1200, day = D(2), navs = [[D(3), '100.00000']];
const reply = u => u.includes('prices.json') ? { date: day, rows: [['INE000A01011', 'TESTREL', 'TEST RELIANCE LTD', price], ['INE000A01029', 'TESTPOW', 'TEST POWER LTD', 50.5], ['INE000A01037', 'OLDCO', 'OLD COMPANY LTD', 9, D(6)]] }
  : u.includes('/search') ? [{ schemeCode: 12, schemeName: 'Test Fund - Direct Plan - Growth' }] : { data: (u.includes('latest') ? navs.slice(0, 1) : navs).map(([d, nav]) => ({ date: dmy(d), nav })) };
try {
  const a = await person(1360, 900), c = await a.createCDPSession(); await c.send('Fetch.enable', { patterns: [{ urlPattern: 'https://api.mfapi.in/*' }, { urlPattern: 'https://raw.githubusercontent.com/*' }] });
  c.on('Fetch.requestPaused', e => c.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }], body: Buffer.from(JSON.stringify(reply(e.request.url))).toString('base64') }).catch(() => {}));
  await a.goto(URL0); await a.waitForSelector('form'); await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', `s${Date.now()}@example.com`); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await fill(a, 'WIFE OR PARTNER', 'asha'); await click(a, 'OPEN THE BOOK'); await has(a, 'ADD YOUR FIRST ACCOUNT');
  const acct = async (name, type, label, v) => { await go(a, 'accounts'); await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', name); await fill(a, 'TYPE', type); await fill(a, label, v); await save(a, 'SAVE ACCOUNT'); };
  await acct('my bank', 'BANK', 'STARTING', '50000'); await acct('demat', 'STOCKS', 'AMOUNT ALREADY', '20000'); await acct('mf', 'MUTUAL FUND', 'AMOUNT ALREADY', '1000');
  const open = async n => { await go(a, 'accounts'); await a.evaluate(n => [...document.querySelectorAll('.acc-main')].find(x => x.querySelector('.acc-name').innerText === n).click(), n); await a.waitForSelector('.acc-top'); };
  const until = v => a.waitForFunction(v => document.querySelector('.acc-top strong')?.innerText === v, { timeout: 6000 }, v).then(() => true, () => false);
  const pick = async (b, l, q) => { await click(a, b); await a.waitForSelector('dialog'); await fill(a, l, q); await a.waitForSelector('.results button'); if (q === 'test') await shot(a, '20-share-search'); await a.evaluate(() => document.querySelector('.results button').click()); };
  await open('DEMAT'); await pick('ADD SHARE', 'SEARCH', 'testrel'); await fill(a, 'QUANTITY YOU HOLD', '10'); await fill(a, 'AVERAGE BUY PRICE', '1000.55'); ok(await has(a, 'INVESTED ₹10,005.50') && await has(a, 'WORTH ₹12,000'), 'cost from the average price'); await shot(a, '21-share-form'); await save(a, 'SAVE SHARE');
  await pick('ADD SHARE', 'SEARCH', 'test'); await fill(a, 'QUANTITY YOU HOLD', '100'); await fill(a, 'AVERAGE BUY PRICE', '60'); await save(a, 'SAVE SHARE'); ok(await until('₹17,050'), 'share list replaces the total');
  price = 1300; day = D(1); await click(a, 'UPDATE PRICES'); ok(await until('₹18,050'), 'a new closing price moves the value');
  await click(a, 'INVEST MORE'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '2600'); await fill(a, 'FROM', 'MY BANK'); await fill(a, 'SHARE', 'TESTREL'); await click(a, 'SAVE', 'dialog'); ok(await has(a, 'ENTER HOW MANY SHARES'), 'share quantity is asked, never guessed'); await fill(a, 'SHARES BOUGHT', '2'); await save(a, 'SAVE'); ok(await until('₹20,650') && await has(a, '2 SHARES OF TESTREL'), 'buying adds shares');
  await click(a, 'ENTRY'); await a.waitForSelector('dialog'); await click(a, 'TRANSFER', 'dialog'); await fill(a, 'AMOUNT', '1300'); await fill(a, 'FROM', 'DEMAT'); await fill(a, 'TO', 'MY BANK'); await fill(a, 'SHARE', 'TESTREL'); await fill(a, 'SHARES SOLD', '1'); await save(a, 'SAVE'); ok(await until('₹19,350'), 'selling takes shares away'); await wide(a, 'shares desktop'); await shot(a, '22-shares');
  await open('MF'); await pick('ADD FUND', 'SEARCH', 'test fund'); await fill(a, 'UNITS YOU HOLD', '10'); await fill(a, 'AMOUNT INVESTED', '900'); await save(a, 'SAVE FUND'); ok(await until('₹1,000'), 'fund added');
  await click(a, 'INVEST MORE'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '5000'); await fill(a, 'FROM', 'MY BANK'); await fill(a, 'DATE', D(2)); await save(a, 'SAVE'); ok(await has(a, '49.998 UNITS (ESTIMATE)'), 'SIP starts as an estimate');
  navs = [[D(1), '200.00000'], [D(2), '125.00000'], ...navs]; await click(a, 'UPDATE PRICES'); ok(await has(a, '39.998 UNITS OF') && await until('₹9,999.60'), 'units set right from the NAV of the SIP date, not the latest'); await shot(a, '23-settled');
  const row = () => a.evaluate(() => [...document.querySelectorAll('button.line')].find(x => x.innerText.includes('39.998')).click());
  await row(); await a.waitForSelector('dialog'); await fill(a, 'NOTE', 'sip'); await save(a, 'SAVE CHANGES'); ok(await has(a, 'SIP') && await has(a, '39.998 UNITS OF'), 'editing a note leaves the units alone');
  await row(); await a.waitForSelector('dialog'); await fill(a, 'UNITS BOUGHT', '39.5'); await save(a, 'SAVE CHANGES'); navs = [[D(0), '200.00000'], ...navs]; await click(a, 'UPDATE PRICES'); await new Promise(r => setTimeout(r, 800)); ok(await has(a, '39.5 UNITS OF') && await until('₹9,900'), 'typed units are never changed');
  await go(a, 'home'); await a.setViewport({ width: 390, height: 844 }); await open('DEMAT'); await wide(a, 'shares phone'); await shot(a, '24-phone-shares');
  await finish();
} catch (e) { await finish(e); }
