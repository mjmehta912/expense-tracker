// Going back returns to the same spot in a list. Run like e2e.mjs.
import { click, fill, finish, go, has, ok, person, save, URL0 } from './browser.mjs';
try {
  const a = await person(390, 600); await a.goto(URL0); await a.waitForSelector('form');
  await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', `y${Date.now()}@example.com`); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await fill(a, 'WIFE OR PARTNER', 'asha'); await click(a, 'OPEN THE BOOK'); await has(a, 'ADD YOUR FIRST ACCOUNT'); await go(a, 'accounts');
  for (let i = 1; i <= 8; i++) { await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', `bank ${i}`); await fill(a, 'TYPE', 'BANK'); await fill(a, 'STARTING', '1000'); await save(a, 'SAVE ACCOUNT'); }
  const y = () => a.evaluate(() => scrollY), pause = () => new Promise(r => setTimeout(r, 300));
  const enter = async () => { await a.evaluate(() => { scrollTo(0, 400); [...document.querySelectorAll('.acc-main')].find(x => x.innerText.includes('BANK 6')).click(); }); await a.waitForSelector('.acc-top'); await pause(); };
  await enter(); ok(await y() === 0, 'an account opens at the top');
  await a.evaluate(() => document.querySelector('[aria-label="BACK TO ACCOUNTS"]').click()); await pause(); ok(await y() === 400, 'the arrow returns to the same spot: ' + await y());
  await enter(); await a.goBack(); await pause(); ok(await y() === 400, 'so does the back button: ' + await y());
  await go(a, 'entries'); await go(a, 'accounts'); await pause(); ok(await y() === 0, 'opened from the menu, the list starts at the top');
  await finish();
} catch (e) { await finish(e); }
