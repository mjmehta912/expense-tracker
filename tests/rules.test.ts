import { afterAll, beforeAll, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, Timestamp, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;
const as = (u: string) => env.authenticatedContext(u).firestore() as any;
const H = 'households/h1', later = () => Timestamp.fromMillis(Date.now() + 1e7), CODE = 'ABCDEFGHJK22';
const join = (u: string, code: string, drop = true) => { const db = as(u), b = writeBatch(db); b.set(doc(db, H), { members: { [u]: true }, joinedWith: code }, { merge: true }); if (drop) b.delete(doc(db, 'invites', code)); return b.commit(); };
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  await env.clearFirestore();
});
afterAll(() => env.cleanup());

test('only the couple can reach the book', async () => {
  await assertSucceeds(setDoc(doc(as('him'), H), { owner: 'him', members: { him: true } }));
  await assertSucceeds(setDoc(doc(as('him'), H, 'book/main'), { a: 1 }));
  await assertSucceeds(setDoc(doc(as('him'), H, 'months/2026-12'), { t: {} }));
  await assertFails(setDoc(doc(as('him'), H, 'months/junk'), { t: {} }));
  for (const db of [as('thief'), env.unauthenticatedContext().firestore() as any]) {
    await assertFails(getDoc(doc(db, H))); await assertFails(getDoc(doc(db, H, 'book/main')));
    await assertFails(getDocs(collection(db, H, 'months'))); await assertFails(setDoc(doc(db, H, 'months/2026-12'), { t: {} }));
    await assertFails(getDocs(collection(db, 'households'))); await assertFails(getDocs(collection(db, 'invites')));
  }
  await assertFails(setDoc(doc(as('thief'), H, 'book/main'), { a: 2 }));
  { const db = as('thief'), b = writeBatch(db); b.set(doc(db, H), { members: { thief: true } }, { merge: true }); b.set(doc(db, H, 'book/main'), { a: 2 }); await assertFails(b.commit()); }
  await assertFails(setDoc(doc(as('thief'), H), { members: { thief: true } }, { merge: true }));
  await assertFails(setDoc(doc(as('thief'), 'invites', 'MYOWNCODE1234'), { hid: 'h1', expires: later() }));
  await assertFails(setDoc(doc(as('thief'), 'profiles/him'), { hid: 'x' }));
});
test('an invite works once, unexpired, for one person', async () => {
  await assertSucceeds(setDoc(doc(as('him'), 'invites', 'EXPIRED12345'), { hid: 'h1', expires: Timestamp.fromMillis(1) }));
  await assertFails(join('her', 'EXPIRED12345'));
  await assertSucceeds(setDoc(doc(as('him'), 'invites', CODE), { hid: 'h1', expires: later() }));
  await assertFails(join('her', CODE, false));                       // must burn the code
  await assertFails(deleteDoc(doc(as('thief'), 'invites', CODE)));
  await assertSucceeds(join('her', CODE));
  await assertSucceeds(getDoc(doc(as('her'), H, 'book/main')));
  await assertFails(join('thief', CODE));
  await assertSucceeds(setDoc(doc(as('her'), 'invites', 'THIRDPERSON1'), { hid: 'h1', expires: later() }));
  await assertFails(join('thief', 'THIRDPERSON1'));                  // two people at most
});
test('old app data stays private to its owner', async () => {
  await assertSucceeds(setDoc(doc(as('him'), 'expenses/e1'), { uid: 'him', amount: 1 }));
  await assertSucceeds(getDoc(doc(as('him'), 'expenses/e1'))); await assertFails(getDoc(doc(as('thief'), 'expenses/e1')));
});
