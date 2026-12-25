import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { isShared, leave, SHARED_IDLE, stillHere } from './lib/firebase';
import { useStore } from './lib/store';
import { hashPin, type Pin } from './lib/pin';
import { Field, Modal } from './ui';

const AWAY = 5_000, IDLE = 120_000, TRIES = 5;

/** '' when right, else what to show. The count is kept on the device, so a reload does not give more tries. */
async function check(uid: string, pin: Pin, typed: string) {
  const key = 'pin-tries:' + uid, n = Number(localStorage.getItem(key)) + 1;
  localStorage.setItem(key, String(n));
  if (n <= TRIES && await hashPin(typed, pin.salt) === pin.hash) { localStorage.removeItem(key); return ''; }
  if (n >= TRIES) { await leave(true); localStorage.removeItem(key); return 'SIGNED OUT'; }
  return `WRONG PIN. ${TRIES - n} ${TRIES - n === 1 ? 'TRY' : 'TRIES'} LEFT, THEN YOU ARE SIGNED OUT.`;
}

// Plain text input with hidden digits, so browsers do not offer to save the PIN over the login password.
const PinInput = ({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) =>
  <input className="raw pin" inputMode="numeric" autoComplete="off" required pattern="[0-9]{4}" title="4 DIGITS" maxLength={4} disabled={disabled} value={value} onChange={e => onChange(e.target.value.replace(/\D/g, ''))} />;

/** Hides the app behind the PIN. The app stays mounted, so a half-typed entry is still there after unlocking. */
export function Guard({ children }: { children: ReactNode }) {
  const { user, pin, unlocked, setUnlocked } = useStore();
  const locked = !!user && !!pin && !unlocked;
  useEffect(() => {
    if (!user) return;
    const root = document.documentElement;
    let last = Date.now(), left = document.hidden ? last : 0;
    let going = false;
    // A shared computer signs out by itself; elsewhere only the PIN comes up.
    const lock = () => { flushSync(() => setUnlocked(false)); if (isShared() && !going && Date.now() - last >= SHARED_IDLE) { going = true; leave(true); } };
    const seen = () => {
      if (document.hidden) { left ||= Date.now(); if (pin) root.dataset.away = ''; return; }
      if (left && Date.now() - left >= AWAY) lock();
      left = 0; last = Date.now(); delete root.dataset.away;
    };
    // Checked before the clock restarts, so waking a sleeping computer cannot skip the lock.
    const active = () => { if (Date.now() - last >= IDLE) lock(); last = Date.now(); };
    const t = setInterval(() => { if (Date.now() - last >= IDLE) lock(); else stillHere(last); }, 5_000);
    const evs = ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel', 'touchmove'];
    evs.forEach(e => addEventListener(e, active, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', seen);
    return () => { clearInterval(t); evs.forEach(e => removeEventListener(e, active, { capture: true })); document.removeEventListener('visibilitychange', seen); delete root.dataset.away; };
  }, [user, pin, setUnlocked]);
  return <><div className={locked ? 'veil' : undefined}>{children}</div>{locked && <LockScreen />}</>;
}

function LockScreen() {
  const { user, pin, setUnlocked, savePin, say } = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [v, setV] = useState(''), [pw, setPw] = useState(''), [forgot, setForgot] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  useEffect(() => { if (!busy) ref.current?.querySelector('input')?.focus(); }, [busy, forgot]);
  const type = async (x: string) => {
    setV(x); if (x.length < 4) return;
    setBusy(true);
    try { const bad = await check(user!.uid, pin!, x); if (!bad) return setUnlocked(true); setMsg(bad); } catch { setMsg('THAT DID NOT WORK. TRY AGAIN.'); }
    setV(''); setBusy(false);
  };
  const reset = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      await reauthenticateWithCredential(user!, EmailAuthProvider.credential(user!.email!, pw));
      localStorage.removeItem('pin-tries:' + user!.uid);
      setUnlocked(true); savePin(null); say('PIN REMOVED. SET A NEW ONE IN SETTINGS');
    } catch (x) { const c = (x as { code?: string }).code; setMsg(c === 'auth/network-request-failed' ? 'NO CONNECTION. TRY AGAIN WHEN YOU ARE ONLINE.' : c === 'auth/too-many-requests' ? 'TOO MANY TRIES. WAIT A FEW MINUTES.' : 'WRONG PASSWORD.'); setBusy(false); }
  };
  return (
    // Chrome lets a second Esc close any dialog, so it opens itself again.
    <dialog ref={ref} className="lock" aria-label="LOCKED" onCancel={e => e.preventDefault()} onClose={e => { if (e.currentTarget.isConnected) e.currentTarget.showModal(); }}>
      <form className="form single" onSubmit={forgot ? reset : e => e.preventDefault()}>
        <div className="brand">GHAR KHATA</div>
        {forgot ? <Field label="LOGIN PASSWORD" hint={<span className="raw">{user!.email}</span>}><input className="raw" type="password" required autoComplete="current-password" value={pw} disabled={busy} onChange={e => setPw(e.target.value)} /></Field>
          : <Field label="ENTER YOUR PIN"><PinInput value={v} onChange={type} disabled={busy} /></Field>}
        {msg && <p className="err" role="alert">{msg}</p>}
        {forgot && <button className="btn primary" disabled={busy}>UNLOCK AND REMOVE PIN</button>}
        <div className="row"><button type="button" className="link" onClick={() => { setForgot(!forgot); setMsg(''); setPw(''); }}>{forgot ? 'USE PIN' : 'FORGOT PIN'}</button><button type="button" className="link" onClick={() => leave(true)}>SIGN OUT</button></div>
      </form>
    </dialog>
  );
}

export function PinSettings() {
  const { pin, setUnlocked } = useStore(); const [form, setForm] = useState<'set' | 'off' | null>(null);
  return <><h2>PIN LOCK</h2>
    <p className="help">{pin ? 'ASKS FOR YOUR PIN WHEN YOU OPEN THE APP, COME BACK AFTER 5 SECONDS, OR LEAVE IT UNTOUCHED FOR 2 MINUTES.' : 'SET A 4-DIGIT PIN SO NOBODY ELSE CAN OPEN YOUR BOOK ON A PHONE OR COMPUTER YOU LEFT SIGNED IN.'}</p>
    <div className="row start">{pin ? <><button className="btn" onClick={() => setUnlocked(false)}>LOCK NOW</button><button className="btn" onClick={() => setForm('set')}>CHANGE PIN</button><button className="btn" onClick={() => setForm('off')}>TURN OFF</button></> : <button className="btn primary" onClick={() => setForm('set')}>SET PIN</button>}</div>
    {form && <PinForm off={form === 'off'} onClose={() => setForm(null)} />}</>;
}

function PinForm({ off, onClose }: { off: boolean; onClose: () => void }) {
  const { user, pin, savePin, setUnlocked, say } = useStore(); const [had] = useState(pin);
  const [old, setOld] = useState(''), [a, setA] = useState(''), [b, setB] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!off && a !== b) return setMsg('THE TWO PINS DO NOT MATCH.');
    setBusy(true);
    try {
      const bad = had ? await check(user!.uid, had, old) : '';
      if (bad) { setMsg(bad); setOld(''); setBusy(false); return; }
      const salt = crypto.randomUUID(), next = off ? null : { salt, hash: await hashPin(a, salt) };
      setUnlocked(true); savePin(next); say(off ? 'PIN TURNED OFF' : 'PIN SAVED FOR ALL YOUR DEVICES'); onClose();
    } catch { setMsg('THAT DID NOT WORK. TRY AGAIN.'); setBusy(false); }
  };
  return <Modal title={off ? 'TURN OFF PIN' : had ? 'CHANGE PIN' : 'SET PIN'} onClose={onClose}><form className="form single" onSubmit={submit}>
    {had && <Field label="CURRENT PIN"><PinInput value={old} onChange={setOld} /></Field>}
    {!off && <><Field label="NEW PIN" hint="4 DIGITS"><PinInput value={a} onChange={setA} /></Field><Field label="NEW PIN AGAIN"><PinInput value={b} onChange={setB} /></Field></>}
    {msg && <p className="err" role="alert">{msg}</p>}<button className="btn primary" disabled={busy}>{off ? 'TURN OFF' : 'SAVE PIN'}</button></form></Modal>;
}
