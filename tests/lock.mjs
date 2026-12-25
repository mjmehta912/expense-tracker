// PIN lock. Runs against `npm run dev:emu` and the emulators. Pass a folder for screenshots.
import { click, errors, fill, finish, go, has, ok, out, person, URL0, wide } from './browser.mjs';
try {
  const mail = `l${Date.now()}@example.com`, a = await person(390, 844);
  const snap = (p, n) => out && p.screenshot({ path: `${out}/${n}.png` });
  const locked = p => p.waitForSelector('dialog.lock[open]', { timeout: 6000 }).then(() => true, () => false);
  const open = p => p.waitForFunction(() => !document.querySelector('dialog.lock'), { timeout: 6000 }).then(() => true, () => false);
  const isLocked = p => p.evaluate(() => !!document.querySelector('dialog.lock'));
  const seen = p => p.evaluate(() => getComputedStyle(document.querySelector('main') ?? document.querySelector('.splash')).visibility);
  // Pretends the tab went to the back for some seconds, by moving the clock.
  const away = (p, sec) => p.evaluate(sec => { const set = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); };
    set(true); const during = getComputedStyle(document.body).visibility, real = Date.now; Date.now = () => real() + sec * 1000; set(false); Date.now = real; return during; }, sec);
  const pin = async (p, v) => { await p.waitForSelector('dialog.lock input:not(:disabled)'); await p.focus('dialog.lock input'); await p.keyboard.type(v); };
  await a.goto(URL0); await a.waitForSelector('form'); await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', mail); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await click(a, 'OPEN THE BOOK'); await has(a, 'ADD YOUR FIRST ACCOUNT');
  await away(a, 60); ok(!await isLocked(a), 'no PIN, no lock');
  await go(a, 'settings'); await click(a, 'SET PIN'); await a.waitForSelector('dialog'); await fill(a, 'NEW PIN', '1234'); await fill(a, 'NEW PIN AGAIN', '1235'); await click(a, 'SAVE PIN', 'dialog'); ok(await has(a, 'DO NOT MATCH'), 'PINs must match');
  await fill(a, 'NEW PIN AGAIN', '1234'); await click(a, 'SAVE PIN', 'dialog'); ok(await has(a, 'CHANGE PIN') && !await isLocked(a), 'PIN set, still open'); await snap(a, 'lock-settings');
  ok(await away(a, 2) === 'hidden', 'nothing shows while the app is in the back'); ok(!await isLocked(a), 'a 2 second look away does not lock');
  await go(a, 'accounts'); await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', 'half typed');
  await away(a, 6); ok(await locked(a), '6 seconds away locks'); ok(await seen(a) === 'hidden', 'book is hidden'); await snap(a, 'lock-phone'); await wide(a, 'lock');
  await a.keyboard.press('Escape'); await a.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 300)); ok(await locked(a) && await seen(a) === 'hidden', 'Esc does not open it');
  await pin(a, '9999'); ok(await has(a, '4 TRIES LEFT'), 'wrong PIN refused'); await pin(a, '1234'); ok(await open(a), 'right PIN opens');
  ok(await a.evaluate(() => [...document.querySelectorAll('dialog input')].some(i => i.value === 'half typed')), 'half-typed form is still there');
  await a.reload(); ok(await locked(a), 'reopening asks for the PIN'); await pin(a, '1234'); await open(a);
  await a.evaluate(() => { const r = Date.now; Date.now = () => r() + 121e3; dispatchEvent(new Event('pointermove')); Date.now = r; }); ok(await locked(a), '2 minutes untouched locks'); await pin(a, '1234'); await open(a);
  // Second device: the password opens it, and the PIN comes along.
  const b = await person(1360, 900); await b.goto(URL0); await b.waitForSelector('form'); await fill(b, 'EMAIL', mail); await fill(b, 'PASSWORD', 'test-pass-1'); await click(b, 'SIGN IN');
  await b.waitForSelector('main'); ok(!await isLocked(b), 'password sign-in does not ask for the PIN'); await away(b, 6); ok(await locked(b), 'same PIN on the second device'); await snap(b, 'lock-desktop');
  await click(b, 'FORGOT PIN'); await b.waitForSelector('dialog.lock input[type=password]'); await fill(b, 'LOGIN PASSWORD', 'nope-nope'); await click(b, 'UNLOCK AND REMOVE PIN'); ok(await has(b, 'WRONG PASSWORD'), 'forgot PIN needs the password');
  await fill(b, 'LOGIN PASSWORD', 'test-pass-1'); await click(b, 'UNLOCK AND REMOVE PIN'); ok(await open(b), 'password removes the PIN');
  await go(a, 'settings'); await click(a, 'SET PIN'); await a.waitForSelector('dialog'); await fill(a, 'NEW PIN', '4321'); await fill(a, 'NEW PIN AGAIN', '4321'); await click(a, 'SAVE PIN', 'dialog'); await has(a, 'LOCK NOW'); await new Promise(r => setTimeout(r, 800)); await away(b, 6); ok(await locked(b), 'PIN set on the phone reaches the open computer');
  await click(a, 'LOCK NOW'); await locked(a); for (let i = 1; i <= 5; i++) { await pin(a, '0000'); if (i < 5) await has(a, `${5 - i} TR`); if (i === 3) { await a.reload(); await locked(a); } }
  ok(await has(a, 'FORGOT PASSWORD') && !await isLocked(a), '5 wrong PINs sign out, also across a reload');
  errors.splice(0, errors.length, ...errors.filter(e => !e.includes('status of 400'))); // the wrong password above
  await finish();
} catch (e) { await finish(e); }
