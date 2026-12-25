import { initializeApp } from 'firebase/app';
import { browserSessionPersistence, connectAuthEmulator, getAuth, indexedDBLocalPersistence, setPersistence, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager, waitForPendingWrites, type Firestore } from 'firebase/firestore';

const emu = import.meta.env.DEV && import.meta.env.VITE_EMU === '1';
// Firebase web config is public by design; firestore.rules is what protects the data.
const app = initializeApp(emu ? { apiKey: 'demo', projectId: 'demo-book' } : { apiKey: "AIzaSyDHkHKIs7LthF_zGb2C8LVDoZ0hUCLzW10", authDomain: "expense-tracker-75e4c.firebaseapp.com", projectId: "expense-tracker-75e4c", storageBucket: "expense-tracker-75e4c.firebasestorage.app", messagingSenderId: "982989424879", appId: "1:982989424879:web:a7aaebb7ef1428c276f31a" });

/** On a shared computer the login lives in the tab, and the book only in memory. */
export const isShared = () => sessionStorage.getItem('shared') === '1';
export const SHARED_IDLE = 600_000;
export const stillHere = (at = Date.now()) => { if (isShared()) sessionStorage.setItem('seen', String(at)); };
// A browser that reopens its old tabs brings the tab's login back too, so an old one is dropped before it is read.
if (isShared() && Date.now() - Number(sessionStorage.getItem('seen')) > SHARED_IDLE) sessionStorage.clear();

export const auth = getAuth(app);
if (emu) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });

/** Opened at sign-in, because only then is it known whether this device may keep a copy. */
export let db: Firestore;
export function openDb() {
  if (db) return;
  db = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: isShared() ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (emu) connectFirestoreEmulator(db, '127.0.0.1', 8085);
  if (localStorage.getItem('unsent')) sent();
}
/** Remembers that something is not online yet, until it is. That copy is never erased without asking. */
export const sent = () => { localStorage.setItem('unsent', '1'); return waitForPendingWrites(db).then(() => localStorage.removeItem('unsent'), () => {}); };

export async function setShared(on: boolean) {
  if (on) { await setPersistence(auth, browserSessionPersistence); sessionStorage.setItem('shared', '1'); stillHere(); await erase(); }
  else { sessionStorage.removeItem('shared'); await setPersistence(auth, indexedDBLocalPersistence).catch(() => {}); }
}
/** Removes the copy of the book from this device. */
export async function erase() {
  if (localStorage.getItem('unsent')) return;
  for (const k of Object.keys(localStorage)) if (/^(firestore_|pin-tries:|lastAccount$|pricesAt$)/.test(k)) localStorage.removeItem(k);
  const names = await indexedDB.databases?.().then(l => l.flatMap(d => d.name ?? []), () => []) ?? [];
  await Promise.all([...new Set([...names, `firestore/[DEFAULT]/${app.options.projectId}/main`])].filter(n => n.startsWith('firestore/')).map(n =>
    new Promise<void>(done => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => done(); })));
}
/** Signs out; the store then erases. Forced, it does not ask, and leaves entries that are not online yet for the next sign-in. */
export async function leave(forced = false) {
  if (db) await Promise.race([sent(), new Promise(r => setTimeout(r, 4000))]);
  if (!forced && localStorage.getItem('unsent')) {
    if (!confirm('SOME CHANGES ARE NOT SAVED ONLINE YET. SIGNING OUT NOW DELETES THEM. SIGN OUT ANYWAY?')) return;
    localStorage.removeItem('unsent');
  }
  await signOut(auth);
}
