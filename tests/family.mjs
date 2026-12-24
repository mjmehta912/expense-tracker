// Family accounts and the investments dashboard. Run like e2e.mjs.
import { click, fill, finish, go, has, ok, person, save, shot, URL0, wide } from './browser.mjs';
const D = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const names = ['ALPHA', 'BRAVO', 'CARBON', 'DELTA', 'ECHO', 'FOXTROT', 'GAMMA', 'HOTEL', 'INDIGO', 'JULIET'];
const list = { date: D(1), rows: names.map((n, i) => [`INE00000000${i}`, n, `${n} INDUSTRIES LTD`, 100 + i * 10, 100]) };
try {
  const a = await person(1360, 900), c = await a.createCDPSession(); await c.send('Fetch.enable', { patterns: [{ urlPattern: 'https://raw.githubusercontent.com/*' }] });
  c.on('Fetch.requestPaused', e => c.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }], body: Buffer.from(JSON.stringify(list)).toString('base64') }).catch(() => {}));
  await a.goto(URL0); await a.waitForSelector('form'); await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', `d${Date.now()}@example.com`); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await fill(a, 'WIFE OR PARTNER', 'asha'); await click(a, 'OPEN THE BOOK'); await has(a, 'ADD YOUR FIRST ACCOUNT');
  const acct = async (name, type, label, v, fam) => { await go(a, 'accounts'); await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', name); await fill(a, 'TYPE', type); await fill(a, label, v); if (fam) { await click(a, 'FAMILY', 'dialog'); await fill(a, 'FAMILY MEMBER', fam); if (fam === 'dad') await shot(a, '30-family-form'); } await save(a, 'SAVE ACCOUNT'); };
  const open = async n => { await go(a, 'accounts'); await a.evaluate(n => [...document.querySelectorAll('.acc-main')].find(x => x.querySelector('.acc-name').innerText === n).click(), n); await a.waitForSelector('.acc-top'); };
  const share = async (n, q, p) => { await click(a, 'ADD SHARE'); await a.waitForSelector('dialog'); await fill(a, 'SEARCH', n); await a.waitForSelector('.results button'); await a.evaluate(() => document.querySelector('.results button').click()); await fill(a, 'QUANTITY YOU HOLD', q); await fill(a, 'AVERAGE BUY PRICE', p); await save(a, 'SAVE SHARE'); };
  await acct('my bank', 'BANK', 'STARTING', '50000'); await acct('my demat', 'STOCKS', 'AMOUNT ALREADY', '100'); await acct('dad demat', 'STOCKS', 'AMOUNT ALREADY', '100', 'dad');
  await open('MY DEMAT'); await share('alpha', '10', '90');
  await open('DAD DEMAT'); for (let i = 0; i < 10; i++) await share(names[i], String(10 + i * 7), String(i % 3 ? 95 : 140));
  await go(a, 'home'); ok(await has(a, '₹51,000'), 'net worth is only ours: 50,000 + 1,000'); ok(await a.evaluate(() => !document.querySelector('main').innerText.includes('DAD DEMAT')), 'no family account on the dashboard');
  await open('DAD DEMAT'); await click(a, 'INVEST MORE'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '1100'); await fill(a, 'SHARE', 'ALPHA'); await fill(a, 'SHARES BOUGHT', '10'); ok(await has(a, 'NO BANK ACCOUNT') && await has(a, '₹110 EACH'), 'no bank account needed, price each is shown'); await shot(a, '31-family-buy'); await save(a, 'SAVE');
  ok(await has(a, '10 SHARES OF ALPHA') && await has(a, 'BOUGHT'), 'bought without a bank');
  await click(a, 'SELL'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '750'); await fill(a, 'SHARE', 'ALPHA'); await fill(a, 'SHARES SOLD', '5'); await save(a, 'SAVE'); ok(await has(a, 'PROFIT BOOKED ₹125'), 'sold without a bank: 750 less 5 x average 125');
  await acct('dad sbi', 'BANK', 'STARTING', '7000', 'dad'); ok(await has(a, 'NOT IN YOUR NET WORTH') && await has(a, 'DAD SBI'), 'a family bank account can come later'); await shot(a, '32-accounts');
  await click(a, 'NEW ENTRY'); await a.waitForSelector('dialog'); await fill(a, 'AMOUNT', '333'); await fill(a, 'ACCOUNT', 'DAD SBI'); await save(a, 'SAVE');
  await go(a, 'home'); ok(await has(a, '₹51,000') && await a.evaluate(() => !document.querySelector('main').innerText.includes('333')), 'family spending is not ours');
  await go(a, 'entries'); ok(await a.evaluate(() => !document.querySelector('.panel').innerText.includes('333')), 'entries leave family out'); await fill(a, 'ACCOUNT', 'DAD SBI'); ok(await has(a, '−₹333'), 'until you pick the account');
  await go(a, 'invest'); ok(await has(a, 'VALUE NOW') && (await a.$eval('.lead strong', e => e.innerText)) === '₹1,000', 'investments open on ours'); await click(a, 'DAD'); ok(await has(a, '₹66,450') && await has(a, 'BOOKED BY SELLING') && await has(a, 'LAST DAY') && await has(a, '2 OTHERS'), "dad's dashboard: " + await a.$eval('.lead strong', e => e.innerText));
  await a.mouse.move(0, 0); await new Promise(r => setTimeout(r, 4800)); await wide(a, 'invest desktop'); await shot(a, '33-invest');
  await a.setViewport({ width: 390, height: 844 }); await wide(a, 'invest phone'); await shot(a, '34-phone-invest'); await go(a, 'accounts'); await wide(a, 'family accounts phone');
  await finish();
} catch (e) { await finish(e); }
