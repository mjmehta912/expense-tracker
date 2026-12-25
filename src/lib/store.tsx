import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, deleteField, doc, FieldPath, getDoc, onSnapshot, serverTimestamp, setDoc, Timestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { Account, Book, For, Txn } from './types';
import { ymOf } from './format';
import { detach } from './ledger';
import type { Pin } from './pin';

interface Toast { text: string; undo?: () => void }
interface Store {
  user: User | null | undefined;           // undefined = still checking
  hid: string | null | undefined;
  pin: Pin | null | undefined; savePin: (p: Pin | null) => void;      // undefined = still loading
  unlocked: boolean; setUnlocked: (v: boolean) => void;
  book: Book | null; txns: Txn[]; ready: boolean; me: 'p1' | 'p2';
  toast: Toast | null; say: (text: string, undo?: () => void) => void;
  saveTxn: (t: Txn, old?: Txn) => void; removeTxn: (t: Txn) => void;
  dropAccount: (id: string) => void;
  put: (path: string[], value: unknown) => void;      // undefined deletes
  startBook: (b: Book) => Promise<void>; join: (code: string) => Promise<void>; invite: () => Promise<string>;
}
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);
/** For screens that only show once the book is loaded. */
export const useBook = () => { const s = useStore(); return { ...s, book: s.book! }; };

const nest = (path: string[], v: unknown) => path.reduceRight<unknown>((o, k) => ({ [k]: o }), v) as Record<string, unknown>;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>();
  const [hid, setHid] = useState<string | null>();
  const [pin, setPin] = useState<Pin | null>();
  const [unlocked, setUnlocked] = useState(false);
  const [book, setBook] = useState<Book | null>(null);
  const [txns, setTxns] = useState<Txn[]>([]);
  const [gotMonths, setGot] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef(0);
  const say = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current); setToast({ text, undo });
    timer.current = window.setTimeout(() => setToast(null), undo ? 7000 : 4500);
  }, []);
  const fail = useCallback((e: { code?: string }) =>
    say(e.code === 'permission-denied' ? 'NOT SAVED: YOU DO NOT HAVE ACCESS TO THIS BOOK' : 'NOT SAVED. CHECK YOUR CONNECTION AND TRY AGAIN'), [say]);
  const loadFail = useCallback(() => say('COULD NOT LOAD YOUR BOOK. CHECK YOUR CONNECTION AND REOPEN THE APP'), [say]);

  // Typing the password unlocks; a login remembered from last time does not.
  const first = useRef(true);
  useEffect(() => onAuthStateChanged(auth, u => { setUnlocked(!first.current && !!u); first.current = false; setPin(undefined); setUser(u); setHid(u ? undefined : null); setBook(null); setTxns([]); setGot(false); }), []);
  useEffect(() => {
    if (!user) return;
    let live = true;
    // Read once: joining and starting set the book directly, so a late server reply cannot undo them.
    getDoc(doc(db, 'profiles', user.uid)).then(s => { if (!live) return; if (s.exists() || !s.metadata.fromCache) setHid(h => h ?? s.data()?.hid ?? null); else loadFail(); }, loadFail);
    return () => { live = false; };
  }, [user, loadFail]);
  // Kept live, so a PIN set at home also locks a computer left open elsewhere.
  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, 'profiles', user.uid), s => { if (s.exists() || !s.metadata.fromCache) setPin(old => { const p: Pin | null = s.data()?.pin ?? null; return old && p && old.hash === p.hash ? old : p; }); }, loadFail);
  }, [user, loadFail]);
  useEffect(() => {
    if (!user || !hid) return;
    const a = onSnapshot(doc(db, 'households', hid, 'book', 'main'), s => {
      const d = s.data();
      if (d) setBook({ people: d.people, accounts: d.accounts ?? {}, categories: d.categories ?? {}, recurring: d.recurring ?? {}, budgets: d.budgets ?? {}, goals: d.goals ?? {} });
    }, loadFail);
    // One document per month keeps a year of entries at 12 reads, well inside the free plan.
    const b = onSnapshot(collection(db, 'households', hid, 'months'), s => {
      const all: Txn[] = s.docs.flatMap(d => Object.values((d.data().t ?? {}) as Record<string, Txn>));
      setTxns(all.sort((x, y) => y.date.localeCompare(x.date) || y.at - x.at)); setGot(true);
    }, loadFail);
    return () => { a(); b(); };
  }, [user, hid, loadFail]);

  const value = useMemo<Store>(() => {
    const month = (t: Txn) => doc(db, 'households', hid!, 'months', ymOf(t.date));
    // Writes are not awaited: they apply at once on this device and sync when online.
    const saveTxn = (t: Txn, old?: Txn) => {
      const b = writeBatch(db);
      if (old && ymOf(old.date) !== ymOf(t.date)) b.set(month(old), nest(['t', old.id], deleteField()), { mergeFields: [new FieldPath('t', old.id)] });
      b.set(month(t), nest(['t', t.id], t), { mergeFields: [new FieldPath('t', t.id)] });
      b.commit().catch(fail);
    };
    return {
      user, hid, pin, unlocked, setUnlocked, book, txns, ready: !!book && gotMonths, toast, say, saveTxn,
      me: book?.people.p2.uid && book.people.p2.uid === user?.uid ? 'p2' : 'p1',
      removeTxn: t => {
        setDoc(month(t), nest(['t', t.id], deleteField()), { mergeFields: [new FieldPath('t', t.id)] }).catch(fail);
        say('ENTRY DELETED', () => { saveTxn(t); setToast(null); });
      },
      savePin: p => { setDoc(doc(db, 'profiles', user!.uid), { pin: p ?? deleteField() }, { merge: true }).catch(fail); },
      // One write for everything, so a half-deleted account cannot happen.
      dropAccount: id => {
        const { gone, changed } = detach(id, txns, book!, Object.values(book!.categories).find(c => c.name === 'LOAN EMI')?.id);
        const months = new Map<string, Record<string, unknown>>();
        const set = (t: Txn, v: unknown) => { const m = ymOf(t.date); months.set(m, { ...months.get(m), [t.id]: v }); };
        gone.forEach(t => set(t, deleteField())); changed.forEach(t => set(t, t));
        const b = writeBatch(db);
        for (const [m, t] of months) b.set(doc(db, 'households', hid!, 'months', m), { t }, { mergeFields: Object.keys(t).map(k => new FieldPath('t', k)) });
        const main: Record<string, Record<string, unknown>> = { accounts: { [id]: deleteField() } }, paths = [new FieldPath('accounts', id)];
        for (const r of Object.values(book!.recurring)) if (r.from === id || r.to === id) {
          (main.recurring ??= {})[r.id] = r.type === 'EMI' && r.to === id ? deleteField() : { ...r, from: r.from === id ? undefined : r.from, to: r.to === id ? undefined : r.to }; paths.push(new FieldPath('recurring', r.id));
        }
        for (const g of Object.values(book!.goals)) if (g.account === id) { (main.goals ??= {})[g.id] = { ...g, account: undefined }; paths.push(new FieldPath('goals', g.id)); }
        b.set(doc(db, 'households', hid!, 'book', 'main'), main, { mergeFields: paths });
        b.commit().catch(fail);
      },
      put: (path, v) => {
        setDoc(doc(db, 'households', hid!, 'book', 'main'), nest(path, v === undefined ? deleteField() : v), { mergeFields: [new FieldPath(...path)] }).catch(fail);
      },
      startBook: async b => {
        const ref = doc(collection(db, 'households'));
        const w = writeBatch(db);
        w.set(ref, { owner: user!.uid, members: { [user!.uid]: true }, createdAt: serverTimestamp() });
        w.set(doc(db, 'households', ref.id, 'book', 'main'), b);
        w.set(doc(db, 'profiles', user!.uid), { hid: ref.id });
        await w.commit(); setHid(ref.id);
      },
      invite: async () => {
        const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const code = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => abc[n % 32]).join('');
        await setDoc(doc(db, 'invites', code), { hid, expires: Timestamp.fromMillis(Date.now() + 7 * 864e5) });
        return code;
      },
      join: async code => {
        const inv = doc(db, 'invites', code);
        const s = await getDoc(inv);
        if (!s.exists() || s.data().expires.toMillis() < Date.now()) throw new Error('THIS CODE IS USED OR EXPIRED. ASK FOR A NEW ONE.');
        const h = s.data().hid as string, uid = user!.uid;
        const w = writeBatch(db);
        w.set(doc(db, 'households', h), { members: { [uid]: true }, joinedWith: code }, { merge: true });
        w.delete(inv);
        w.set(doc(db, 'households', h, 'book', 'main'), { people: { p2: { uid } } }, { merge: true });
        w.set(doc(db, 'profiles', uid), { hid: h });
        await w.commit(); setHid(h);
      },
    };
  }, [user, hid, pin, unlocked, book, txns, gotMonths, toast, say, fail]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const accWho = (b: Book, a: Account) => a.family ?? whoName(b, a.owner);
export const whoName = (b: Book, w: For) => (w === 'p1' || w === 'p2' ? b.people[w].name : w);
