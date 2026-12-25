// Spending for the family or the house. Runs against `npm run dev:emu` and the emulators. Pass a folder for screenshots.
import { click, fill, finish, go, has, ok, person, save, shot, URL0, wide } from './browser.mjs';
try {
  const a = await person(390, 844); await a.goto(URL0); await a.waitForSelector('form'); await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', `s${Date.now()}@example.com`); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await click(a, 'OPEN THE BOOK'); await has(a, 'ADD YOUR FIRST'); await go(a, 'accounts');
  await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', 'sbi'); await fill(a, 'TYPE', 'BANK'); await fill(a, 'STARTING BALANCE', '50000'); await save(a, 'SAVE ACCOUNT');
  const add = async () => { await a.click('.fab'); await a.waitForSelector('dialog'); };
  const spend = async (amt, w) => { await add(); await fill(a, 'AMOUNT', amt); await fill(a, 'ACCOUNT', 'SBI'); await click(a, w, 'dialog'); if (w === 'HOME') { await shot(a, 'spent-for'); await wide(a, 'entry form'); } await save(a, 'SAVE'); };
  await spend('700', 'FAMILY'); await spend('300', 'HOME'); await spend('100', 'BOTH');
  await go(a, 'home'); await a.waitForSelector('.split'); const split = await a.evaluate(() => document.querySelector('.split').innerText.replace(/\s+/g, ' ')); ok(/FAMILY ₹700/.test(split) && /HOME ₹300/.test(split) && /BOTH ₹100/.test(split), 'dashboard splits it: ' + split);
  await go(a, 'entries'); await fill(a, 'WHOSE', 'HOME'); ok(await has(a, '1 ENTRY') && await has(a, 'OUT ₹300'), 'entries can be filtered by HOME');
  await add(); await click(a, 'HOME', 'dialog'); await click(a, 'INCOMING', 'dialog'); const opts = await a.evaluate(() => [...document.querySelectorAll('dialog [aria-label=WHO] button')].map(b => b.innerText + (b.ariaPressed === 'true' ? '*' : '')).join()); ok(opts === 'RAHUL,PARTNER,BOTH*', 'money in has no FAMILY or HOME: ' + opts); await a.click('dialog [aria-label=CLOSE]');
  await go(a, 'monthly'); await click(a, 'ADD'); await a.waitForSelector('dialog'); await fill(a, 'NAME', 'light bill'); await fill(a, 'AMOUNT', '900'); await fill(a, 'USUALLY', 'SBI');
  await a.evaluate(() => { const s = [...document.querySelectorAll('dialog .field')].find(f => f.innerText.startsWith('CATEGORY')).querySelector('select'); s.value = s.options[1].value; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await click(a, 'HOME', 'dialog'); await save(a, 'SAVE'); ok(await a.waitForFunction(() => [...document.querySelectorAll('button.line')].some(b => b.innerText.includes('LIGHT BILL') && b.innerText.includes('· HOME')), { timeout: 5000 }).then(() => true, () => false), 'a repeating bill can be for HOME');
  await finish();
} catch (e) { await finish(e); }
