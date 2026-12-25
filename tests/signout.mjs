// What stays on a device. Runs against `npm run dev:emu` and the emulators. Pass a folder for screenshots.
import { br, click, errors, fill, finish, go, has, ok, person, save, shot, URL0 } from './browser.mjs';
try {
  const mail = `o${Date.now()}@example.com`, a = await person(1360, 900), ctx = a.browserContext();
  const kept = p => p.evaluate(async () => (await indexedDB.databases()).filter(d => d.name.startsWith('firestore/')).length);
  const gone = async p => { for (let i = 0; i < 25; i++) { if (await kept(p).catch(() => 1) === 0) return true; await new Promise(r => setTimeout(r, 200)); } return false; };
  const signIn = async (p, shared) => { await p.waitForSelector('form'); await fill(p, 'EMAIL', mail); await fill(p, 'PASSWORD', 'test-pass-1'); if (shared) await p.click('.check input'); await click(p, 'SIGN IN'); await p.waitForSelector('main'); };
  await a.goto(URL0); await a.waitForSelector('form'); await shot(a, 'sign-in'); await click(a, 'CREATE A LOGIN'); await fill(a, 'EMAIL', mail); await fill(a, 'PASSWORD', 'test-pass-1'); await click(a, 'CREATE LOGIN');
  await fill(a, 'YOUR NAME', 'rahul'); await click(a, 'OPEN THE BOOK'); await has(a, 'ADD YOUR FIRST'); ok(await kept(a) > 0, 'own device keeps a copy for offline');
  const account = async n => { await go(a, 'accounts'); await click(a, 'ADD ACCOUNT'); await a.waitForSelector('dialog'); await fill(a, 'ACCOUNT NAME', n); await fill(a, 'STARTING BALANCE', '500'); await save(a, 'SAVE ACCOUNT'); };
  await account('first');
  const b = await ctx.newPage(); await b.goto(URL0); await b.waitForSelector('main'); await go(a, 'settings'); await click(a, 'SIGN OUT');
  const other = await has(b, 'FORGOT PASSWORD'); await a.bringToFront(); ok(await has(a, 'FORGOT PASSWORD') && other, 'sign-out reaches every tab');   // a tab in the back does not draw, so each is looked at in front ok(await gone(a), 'sign-out erases the copy'); ok(await a.evaluate(() => !Object.keys(localStorage).some(k => /^firestore_|lastAccount/.test(k))), 'and the small leftovers'); await b.close();
  await signIn(a); await go(a, 'accounts'); ok(await has(a, 'FIRST'), 'the book comes back at sign-in');
  // Offline: nothing typed may be lost without asking.
  await a.setOfflineMode(true); await account('offline one'); let asked = ''; const no = d => { asked = d.message(); d.dismiss(); }; a.once('dialog', no); await go(a, 'settings'); await click(a, 'SIGN OUT'); for (let i = 0; i < 40 && !asked; i++) await new Promise(r => setTimeout(r, 200));
  ok(asked.includes('NOT SAVED ONLINE') && await has(a, 'SIGNING OUT ALSO'), 'asks before dropping unsaved entries, and can be cancelled');
  await a.setOfflineMode(false); await a.waitForFunction(() => !localStorage.getItem('unsent'), { timeout: 20000 }); await click(a, 'SIGN OUT'); await has(a, 'FORGOT PASSWORD'); ok(await gone(a), 'erased once everything is online');
  // Shared computer.
  await signIn(a, true); await go(a, 'accounts'); ok(await has(a, 'OFFLINE ONE'), 'entry made offline was kept'); ok(await kept(a) === 0, 'shared computer: no copy on disk');
  await a.reload(); ok(await has(a, 'OFFLINE ONE'), 'a reload stays signed in');
  const c = await ctx.newPage(); await c.goto(URL0); ok(await has(c, 'FORGOT PASSWORD'), 'a new tab has to sign in'); await c.close(); await a.bringToFront();
  await a.evaluate(() => { const r = Date.now; Date.now = () => r() + 601e3; dispatchEvent(new Event('pointermove')); Date.now = r; }); ok(await has(a, 'FORGOT PASSWORD'), '10 minutes untouched signs out');
  await signIn(a, true); await a.evaluate(() => sessionStorage.setItem('seen', '1')); await a.evaluateOnNewDocument(() => { if (!window.name) { window.name = 'x'; sessionStorage.setItem('seen', '1'); } }); await a.reload(); ok(await has(a, 'FORGOT PASSWORD'), 'an old tab brought back is signed out');
  errors.splice(0, errors.length, ...errors.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e)));
  await finish();
} catch (e) { await finish(e); }
