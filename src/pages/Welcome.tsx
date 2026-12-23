import { useState, type FormEvent } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useStore } from '../lib/store';
import type { Account, Book, Recurring, Who } from '../lib/types';
import { addMonths, clean, newId, toPaise, today, ymOf } from '../lib/format';
import { seedCategories } from '../lib/seed';
import { Field, Icon } from '../ui';

const joinCode = new URLSearchParams(location.search).get('join') ?? '';
const MSG: Record<string, string> = {
  'auth/invalid-credential': 'WRONG EMAIL OR PASSWORD.', 'auth/email-already-in-use': 'THIS EMAIL ALREADY HAS A LOGIN. SIGN IN INSTEAD.', 'auth/weak-password': 'USE A LONGER PASSWORD.',
  'auth/invalid-email': 'CHECK THE EMAIL ADDRESS.', 'auth/too-many-requests': 'TOO MANY TRIES. WAIT A FEW MINUTES.', 'auth/network-request-failed': 'NO CONNECTION. TRY AGAIN WHEN YOU ARE ONLINE.',
};
export function Welcome() {
  const [mode, setMode] = useState<'in' | 'up'>(joinCode ? 'up' : 'in');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>, ok = '') => { setBusy(true); setMsg(''); try { await f(); setMsg(ok); } catch (e) { setMsg(MSG[(e as { code: string }).code] ?? 'THAT DID NOT WORK. TRY AGAIN.'); } setBusy(false); };
  const submit = (e: FormEvent) => { e.preventDefault(); if (mode === 'up' && pw.length < 8) return setMsg('USE AT LEAST 8 CHARACTERS IN THE PASSWORD.'); run(() => (mode === 'in' ? signInWithEmailAndPassword : createUserWithEmailAndPassword)(auth, email.trim(), pw)); };
  return (
    <div className="gate">
      <div className="cover"><div className="brand">GHAR KHATA</div><p>ONE BOOK FOR EVERY ACCOUNT IN THE HOUSE.</p></div>
      <form className="form single" onSubmit={submit}>
        <h1>{mode === 'in' ? 'SIGN IN' : 'CREATE YOUR LOGIN'}</h1>
        {joinCode && <p className="help">YOU HAVE BEEN INVITED TO A SHARED BOOK. MAKE YOUR OWN LOGIN TO JOIN IT.</p>}
        <Field label="EMAIL"><input className="raw" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Field label="PASSWORD"><input className="raw" type="password" required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={e => setPw(e.target.value)} /></Field>
        {msg && <p className="err" role="alert">{msg}</p>}
        <button className="btn primary" disabled={busy}>{mode === 'in' ? 'SIGN IN' : 'CREATE LOGIN'}</button>
        <div className="row">
          <button type="button" className="link" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(''); }}>{mode === 'in' ? 'CREATE A LOGIN' : 'I ALREADY HAVE A LOGIN'}</button>
          {mode === 'in' && <button type="button" className="link" onClick={() => email ? run(() => sendPasswordResetEmail(auth, email.trim()), 'IF THIS EMAIL HAS A LOGIN, A RESET LINK IS ON ITS WAY.') : setMsg('TYPE YOUR EMAIL FIRST.')}>FORGOT PASSWORD</button>}
        </div>
      </form>
    </div>
  );
}

interface Row { id: string; kind: Account['kind']; name: string; owner: Who; amt: string; extra: string; stmt: string; due: string }
const row = (kind: Account['kind'], name: string, owner: Who): Row => ({ id: newId(), kind, name, owner, amt: '', extra: '', stmt: '', due: '' });
const START = () => [row('BANK', 'BANK ACCOUNT 1', 'p1'), row('BANK', 'BANK ACCOUNT 2', 'p2'), row('BANK', 'BANK ACCOUNT 3', 'BOTH'), row('CARD', 'CREDIT CARD 1', 'p1'), row('CARD', 'CREDIT CARD 2', 'p2'),
  row('INVEST', 'KOTAK NEO', 'p1'), row('INVEST', 'ACML', 'p1'), row('INVEST', 'MUTUAL FUNDS', 'BOTH'), row('CASH', 'CASH AT HOME', 'BOTH')];

export function StartBook() {
  const { startBook, join } = useStore();
  const [mode, setMode] = useState<'pick' | 'new' | 'join'>(joinCode ? 'join' : 'pick');
  const [code, setCode] = useState(joinCode); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [n1, setN1] = useState(''); const [n2, setN2] = useState(''); const [date, setDate] = useState(today());
  const [rows, setRows] = useState<Row[]>(START);
  const [s1, setS1] = useState(''); const [s2, setS2] = useState('');
  const upd = (id: string, p: Partial<Row>) => setRows(rows.map(r => (r.id === id ? { ...r, ...p } : r)));
  const who = (w: Who) => (w === 'p1' ? clean(n1) || 'YOU' : w === 'p2' ? clean(n2) || 'YOUR WIFE' : 'BOTH');
  async function go(f: () => Promise<void>) { setBusy(true); setErr(''); try { await f(); history.replaceState(null, '', '/'); } catch (e) { const m = (e as Error).message; setErr(m === m.toUpperCase() ? m : 'THAT DID NOT WORK. CHECK YOUR CONNECTION AND TRY AGAIN.'); setBusy(false); } }
  function create(e: FormEvent) {
    e.preventDefault();
    if (new Set(rows.map(r => clean(r.name))).size !== rows.length) return setErr('EACH ACCOUNT NEEDS A DIFFERENT NAME.');
    const accounts: Book['accounts'] = {};
    for (const [i, r] of rows.entries()) {
      const a = toPaise(r.amt || '0'), x = r.extra && r.kind !== 'LOAN' ? toPaise(r.extra) : undefined;
      if (a === null || x === null || (r.kind === 'LOAN' && r.extra && isNaN(+r.extra))) return setErr(`CHECK THE NUMBERS FOR ${clean(r.name)}.`);
      const debt = r.kind === 'CARD' || r.kind === 'LOAN';
      const v: Account = { id: r.id, name: clean(r.name), kind: r.kind, owner: r.owner, opening: debt ? -a : a, openingDate: date, order: i };
      if (r.kind === 'INVEST') v.cost = x ?? a;
      if (r.kind === 'CARD') Object.assign(v, { limit: x, stmtDay: +r.stmt || 1, dueDay: +r.due || 20 });
      if (r.kind === 'LOAN') v.rate = +r.extra || 0;
      accounts[r.id] = v;
    }
    const categories = seedCategories(), sal = Object.values(categories).find(c => c.name === 'SALARY')!.id, recurring: Book['recurring'] = {}, ym = ymOf(date);
    for (const [w, v] of [['p1', s1], ['p2', s2]] as const) {
      const amount = v ? toPaise(v) : 0;
      if (amount === null) return setErr('CHECK THE SALARY AMOUNTS.');
      const to = rows.find(r => r.kind === 'BANK' && r.owner === w)?.id ?? rows.find(r => r.kind === 'BANK')?.id;
      if (!amount || !to) continue;
      const id = newId();
      // His arrives on the 10th for the month before; hers on the last day of the month itself.
      const r: Recurring = { id, name: `${who(w)} SALARY`, type: 'INCOME', amount, day: w === 'p1' ? 10 : 0, start: w === 'p1' && +date.slice(8) > 10 ? addMonths(ym, 1) : ym, to, cat: sal, who: w, prevMonth: w === 'p1' || undefined };
      recurring[id] = r;
    }
    go(() => startBook({ people: { p1: { name: clean(n1), uid: auth.currentUser!.uid }, p2: { name: clean(n2) } }, accounts, categories, recurring, budgets: {}, goals: {} }));
  }
  const head = <header className="setup-head"><div className="brand">GHAR KHATA</div><button className="link light" onClick={() => signOut(auth)}>SIGN OUT</button></header>;
  if (mode === 'pick') return <div className="setup">{head}<section className="panel narrow"><h1>SET UP YOUR BOOK</h1><p className="help">ONE OF YOU STARTS THE BOOK, THEN INVITES THE OTHER.</p><button className="btn primary" onClick={() => setMode('new')}>START OUR BOOK</button><button className="btn" onClick={() => setMode('join')}>I HAVE AN INVITE CODE</button></section></div>;
  if (mode === 'join') return <div className="setup">{head}<form className="panel narrow" onSubmit={e => { e.preventDefault(); go(() => join(clean(code))); }}><h1>JOIN THE BOOK</h1><Field label="INVITE CODE"><input required value={code} onChange={e => setCode(e.target.value)} autoComplete="off" /></Field>{err && <p className="err" role="alert">{err}</p>}<button className="btn primary" disabled={busy}>JOIN</button><button type="button" className="link" onClick={() => setMode('new')}>START A NEW BOOK INSTEAD</button></form></div>;
  return (
    <div className="setup">{head}
      <form className="panel" onSubmit={create}>
        <h1>START YOUR BOOK</h1>
        <p className="help">FILL IN WHAT YOU KNOW. EVERYTHING HERE CAN BE CHANGED LATER.</p>
        <div className="form">
          <Field label="YOUR NAME"><input required maxLength={20} value={n1} onChange={e => setN1(e.target.value)} /></Field>
          <Field label="YOUR WIFE'S NAME"><input required maxLength={20} value={n2} onChange={e => setN2(e.target.value)} /></Field>
          <Field label="OPENING BALANCES AS OF" hint="AT THE START OF THIS DAY" wide><input type="date" required value={date} onChange={e => e.target.value && setDate(e.target.value)} /></Field>
        </div>
        <h2>ACCOUNTS AND OPENING BALANCES</h2>
        <div className="setup-rows">{rows.map(r => (
          <fieldset key={r.id}><legend>{{ BANK: 'BANK', CARD: 'CREDIT CARD', CASH: 'CASH', INVEST: 'INVESTMENT', LOAN: 'LOAN' }[r.kind]}</legend>
            <Field label="NAME"><input required maxLength={40} value={r.name} onFocus={e => e.target.select()} onChange={e => upd(r.id, { name: e.target.value })} /></Field>
            <Field label="WHOSE"><select value={r.owner} onChange={e => upd(r.id, { owner: e.target.value as Who })}>{(['p1', 'p2', 'BOTH'] as Who[]).map(w => <option key={w} value={w}>{who(w)}</option>)}</select></Field>
            <Field label={r.kind === 'CARD' || r.kind === 'LOAN' ? 'OWED NOW' : r.kind === 'INVEST' ? 'VALUE NOW' : 'BALANCE'}><input inputMode="decimal" placeholder="0" value={r.amt} onChange={e => upd(r.id, { amt: e.target.value })} /></Field>
            {(r.kind === 'CARD' || r.kind === 'INVEST' || r.kind === 'LOAN') && <Field label={{ CARD: 'LIMIT', INVEST: 'PUT IN SO FAR', LOAN: 'INTEREST %' }[r.kind]}><input inputMode="decimal" value={r.extra} onChange={e => upd(r.id, { extra: e.target.value })} /></Field>}
            {r.kind === 'CARD' && <><Field label="STATEMENT DAY"><input type="number" min={1} max={31} placeholder="1" value={r.stmt} onChange={e => upd(r.id, { stmt: e.target.value })} /></Field><Field label="DUE DAY"><input type="number" min={1} max={31} placeholder="20" value={r.due} onChange={e => upd(r.id, { due: e.target.value })} /></Field></>}
            <button type="button" className="iconbtn" aria-label={`REMOVE ${r.name}`} onClick={() => setRows(rows.filter(x => x !== r))}><Icon n="close" /></button>
          </fieldset>))}
        </div>
        <div className="row start">{([['BANK', 'BANK'], ['CARD', 'CARD'], ['INVEST', 'INVESTMENT'], ['LOAN', 'LOAN'], ['CASH', 'CASH']] as const).map(([k, l]) => <button type="button" key={k} className="btn small" onClick={() => setRows([...rows, row(k, '', 'p1')])}><Icon n="plus" />{l}</button>)}</div>
        <h2>MONTHLY SALARIES</h2>
        <div className="form">
          <Field label={`${who('p1')} · ARRIVES ON THE 10TH`} hint="COUNTED FOR THE MONTH BEFORE"><input inputMode="decimal" value={s1} onChange={e => setS1(e.target.value)} placeholder="0" /></Field>
          <Field label={`${who('p2')} · ARRIVES ON THE LAST DAY`}><input inputMode="decimal" value={s2} onChange={e => setS2(e.target.value)} placeholder="0" /></Field>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy}>OPEN THE BOOK</button>
      </form>
    </div>
  );
}
