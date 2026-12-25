import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from './lib/store';
import { refreshPrices, settleUnits } from './lib/nav';
import type { Txn } from './lib/types';
import { Icon } from './ui';
import { AccountForm, EntryForm, type Draft } from './forms';
import { Welcome, StartBook } from './pages/Welcome';
import { Home } from './pages/Home';
import { Entries } from './pages/Entries';
import { Accounts } from './pages/Accounts';
import { Invest } from './pages/Invest';
import { Garage } from './pages/Garage';
import { Monthly, Targets } from './pages/Plan';
import { Reports, Settings } from './pages/Reports';

interface Nav { go: (hash: string) => void; q: URLSearchParams; add: (d?: Draft) => void; edit: (t: Txn) => void }
const NavCtx = createContext<Nav>(null!);
export const useNav = () => useContext(NavCtx);

const PAGES = [['home', 'DASHBOARD', Home, 'home'], ['accounts', 'ACCOUNTS', Accounts, 'wallet'], ['entries', 'ENTRIES', Entries, 'list'], ['monthly', 'BILLS & SALARY', Monthly, 'bill'], ['invest', 'INVESTMENTS', Invest, 'trend'], ['targets', 'LIMITS & GOALS', Targets, 'target'], ['garage', 'GARAGE', Garage, 'car'], ['reports', 'REPORTS', Reports, 'chart'], ['settings', 'SETTINGS', Settings, 'gear']] as const;

export function App() {
  const s = useStore();
  const [hash, setHash] = useState(location.hash.slice(1) || 'home');
  const [form, setForm] = useState<{ draft: Draft; old?: Txn } | null>(null);
  useEffect(() => { const f = () => { setHash(location.hash.slice(1) || 'home'); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  // Fresh fund prices when the book opens, and when the app comes back to the front.
  const store = useRef(s); store.current = s;
  useEffect(() => {
    if (!s.ready) return;
    const f = () => { const { book, put } = store.current; if (book && navigator.onLine && !document.hidden) refreshPrices(book, put).catch(() => {}); };
    f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, [s.ready]);
  useEffect(() => { if (s.ready && navigator.onLine) settleUnits(() => store.current); }, [s.ready, s.book, s.txns]);
  const nav = useMemo<Nav>(() => ({
    go: h => { location.hash = h; }, q: new URLSearchParams(hash.split('?')[1] ?? ''),
    add: (draft = {}) => setForm({ draft }), edit: t => setForm({ draft: t, old: t }),
  }), [hash]);
  const toast = <div className="toast-wrap" role="status">{s.toast && <div className="toast">{s.toast.text}{s.toast.undo && <button onClick={s.toast.undo}>UNDO</button>}</div>}</div>;

  if (s.user === undefined || (s.user && (s.hid === undefined || s.pin === undefined))) return <><div className="splash">OPENING YOUR BOOK…</div>{toast}</>;
  if (!s.user) return <Welcome />;
  if (!s.hid) return <><StartBook />{toast}</>;
  if (!s.ready) return <><div className="splash">OPENING YOUR BOOK…</div>{toast}</>;

  const id = hash.split('?')[0], page = PAGES.find(p => p[0] === id) ?? PAGES[0], Page = page[2];
  const link = (p: (typeof PAGES)[number], label = p[1] as string) => <a key={p[0]} href={'#' + p[0]} aria-current={p === page ? 'page' : undefined}><Icon n={p[3]} /><span>{label}</span></a>;
  return (
    <NavCtx.Provider value={nav}>
      <div className="shell">
        <nav className="side" aria-label="MAIN">
          <div className="brand">GHAR KHATA<small>{s.book!.people.p1.name} & {s.book!.people.p2.name}</small></div>
          <button className="btn add" onClick={() => nav.add()}><Icon n="plus" />NEW ENTRY</button>
          {PAGES.map(p => link(p))}
        </nav>
        <main><div className="more">{PAGES.slice(4).map(p => <a key={p[0]} className="btn small" href={'#' + p[0]} aria-current={p === page ? 'page' : undefined}>{p[0] === 'targets' ? 'LIMITS' : p[1]}</a>)}</div><Page /></main>
        <nav className="tabs" aria-label="MAIN">
          {link(PAGES[0], 'HOME')}{link(PAGES[1])}
          <button className="fab" aria-label="NEW ENTRY" onClick={() => nav.add()}><Icon n="plus" /></button>
          {link(PAGES[2])}{link(PAGES[3], 'BILLS')}
        </nav>
      </div>
      {form && !form.old && !Object.keys(s.book!.accounts).length ? <AccountForm onClose={() => setForm(null)} /> : form && <EntryForm {...form} onClose={() => setForm(null)} />}
      {toast}
    </NavCtx.Provider>
  );
}
