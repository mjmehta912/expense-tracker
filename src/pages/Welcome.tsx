import { useState, type FormEvent } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, leave, setShared } from '../lib/firebase';
import { useStore } from '../lib/store';
import { clean } from '../lib/format';
import { seedCategories } from '../lib/seed';
import { Field } from '../ui';

const joinCode = new URLSearchParams(location.search).get('join') ?? '';
const MSG: Record<string, string> = {
  'auth/invalid-credential': 'WRONG EMAIL OR PASSWORD.', 'auth/email-already-in-use': 'THIS EMAIL ALREADY HAS A LOGIN. SIGN IN INSTEAD.', 'auth/weak-password': 'USE A LONGER PASSWORD.',
  'auth/invalid-email': 'CHECK THE EMAIL ADDRESS.', 'auth/too-many-requests': 'TOO MANY TRIES. WAIT A FEW MINUTES.', 'auth/network-request-failed': 'NO CONNECTION. TRY AGAIN WHEN YOU ARE ONLINE.',
};
export function Welcome() {
  const [mode, setMode] = useState<'in' | 'up'>(joinCode ? 'up' : 'in');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [shared, setSharedBox] = useState(false); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>, ok = '') => { setBusy(true); setMsg(''); try { await f(); setMsg(ok); } catch (e) { setMsg(MSG[(e as { code: string }).code] ?? 'THAT DID NOT WORK. TRY AGAIN.'); } setBusy(false); };
  const submit = (e: FormEvent) => { e.preventDefault(); if (mode === 'up' && pw.length < 8) return setMsg('USE AT LEAST 8 CHARACTERS IN THE PASSWORD.'); run(async () => { await setShared(shared); await (mode === 'in' ? signInWithEmailAndPassword : createUserWithEmailAndPassword)(auth, email.trim(), pw); }); };
  return (
    <div className="gate">
      <div className="cover"><div className="brand">GHAR KHATA</div><p>ONE BOOK FOR EVERY ACCOUNT IN THE HOUSE.</p></div>
      <form className="form single" onSubmit={submit}>
        <h1>{mode === 'in' ? 'SIGN IN' : 'CREATE YOUR LOGIN'}</h1>
        {joinCode && <p className="help">YOU HAVE BEEN INVITED TO A SHARED BOOK. MAKE YOUR OWN LOGIN TO JOIN IT.</p>}
        <Field label="EMAIL"><input className="raw" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Field label="PASSWORD"><input className="raw" type="password" required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={e => setPw(e.target.value)} /></Field>
        <label className="check"><input type="checkbox" checked={shared} onChange={e => setSharedBox(e.target.checked)} /><span>THIS IS A SHARED OR OFFICE COMPUTER<small>NOTHING IS KEPT HERE. CLOSING THE TAB, OR 10 MINUTES WITHOUT USE, SIGNS YOU OUT.</small></span></label>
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

export function StartBook() {
  const { startBook, join } = useStore();
  const [mode, setMode] = useState<'new' | 'join'>(joinCode ? 'join' : 'new');
  const [code, setCode] = useState(joinCode); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [n1, setN1] = useState(''); const [n2, setN2] = useState('');
  async function go(f: () => Promise<void>) { setBusy(true); setErr(''); try { await f(); history.replaceState(null, '', '/'); } catch (e) { const m = (e as Error).message; setErr(m === m.toUpperCase() ? m : 'THAT DID NOT WORK. CHECK YOUR CONNECTION AND TRY AGAIN.'); setBusy(false); } }
  const create = () => startBook({ people: { p1: { name: clean(n1), uid: auth.currentUser!.uid }, p2: { name: clean(n2) || 'PARTNER' } }, accounts: {}, categories: seedCategories(), recurring: {}, budgets: {}, goals: {}, garage: {} });
  return <div className="setup"><header className="setup-head"><div className="brand">GHAR KHATA</div><button className="link light" onClick={() => leave()}>SIGN OUT</button></header>
    {mode === 'new' ? <form className="panel narrow" onSubmit={e => { e.preventDefault(); go(create); }}><h1>START YOUR BOOK</h1><p className="help">YOU ADD YOUR OWN ACCOUNTS NEXT.</p>
      <Field label="YOUR NAME"><input required maxLength={20} value={n1} onChange={e => setN1(e.target.value)} /></Field>
      <Field label="WIFE OR PARTNER (OPTIONAL)" hint="YOU CAN INVITE THEM FROM SETTINGS LATER"><input maxLength={20} value={n2} onChange={e => setN2(e.target.value)} /></Field>
      {err && <p className="err" role="alert">{err}</p>}<button className="btn primary" disabled={busy}>OPEN THE BOOK</button><button type="button" className="link" onClick={() => setMode('join')}>I HAVE AN INVITE CODE</button></form>
    : <form className="panel narrow" onSubmit={e => { e.preventDefault(); go(() => join(clean(code))); }}><h1>JOIN THE BOOK</h1><Field label="INVITE CODE"><input required value={code} onChange={e => setCode(e.target.value)} autoComplete="off" /></Field>{err && <p className="err" role="alert">{err}</p>}<button className="btn primary" disabled={busy}>JOIN</button><button type="button" className="link" onClick={() => setMode('new')}>START A NEW BOOK INSTEAD</button></form>}
  </div>;
}
