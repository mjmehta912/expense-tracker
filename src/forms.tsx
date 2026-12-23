import { useMemo, useState, type FormEvent } from 'react';
import type { Account, Recurring, Txn, TxnType, Who } from './lib/types';
import { useBook, whoName } from './lib/store';
import { addMonths, clean, dayIn, inr, newId, showMonth, toInput, toPaise, today, ymOf } from './lib/format';
import { balance, splitEmi, type Due } from './lib/ledger';
import { AccountSelect, Field, Modal, Seg } from './ui';

const TYPES: [Exclude<TxnType, 'ADJUST'>, string][] = [['EXPENSE', 'SPENT'], ['INCOME', 'RECEIVED'], ['TRANSFER', 'MOVED'], ['EMI', 'LOAN EMI']];
export type Draft = Partial<Txn>;

export function fromDue(d: Due): Draft {
  const { r } = d;
  return { type: r.type, date: d.date > today() ? today() : d.date, amount: r.amount, from: r.from, to: r.to, cat: r.cat, who: r.who, payee: r.name,
    period: r.prevMonth ? addMonths(d.ym, -1) : d.ym, rec: r.id, recMonth: d.ym };
}
const WhoSeg = ({ value, set }: { value: Who; set: (w: Who) => void }) => {
  const { book } = useBook();
  return <Seg label="WHO" value={value} onChange={set} options={(['p1', 'p2', 'BOTH'] as Who[]).map(w => [w, whoName(book, w)])} />;
};

export function EntryForm({ draft, old, onClose }: { draft: Draft; old?: Txn; onClose: () => void }) {
  const { book, txns, user, me, saveTxn, removeTxn, say } = useBook();
  const last = localStorage.getItem('lastFrom') ?? undefined;
  const [type, setType] = useState<TxnType>(draft.type ?? 'EXPENSE');
  const [amt, setAmt] = useState(toInput(draft.amount));
  const [date, setDate] = useState(draft.date ?? today());
  const [period, setPeriod] = useState(draft.period ?? ymOf(draft.date ?? today()));
  const [from, setFrom] = useState(draft.from ?? (draft.type && draft.type !== 'EXPENSE' ? undefined : last && book.accounts[last] ? last : undefined));
  const [to, setTo] = useState(draft.to);
  const [cat, setCat] = useState(draft.cat);
  const [payee, setPayee] = useState(draft.payee ?? '');
  const [note, setNote] = useState(draft.note ?? '');
  const [who, setWho] = useState<Who>(draft.who ?? 'BOTH');
  const [prin, setPrin] = useState(old ? toInput(old.principal) : '');
  const [err, setErr] = useState('');
  const amount = toPaise(amt);
  const known = useMemo(() => { const m = new Map<string, string>(); for (const t of txns) if (t.payee && !m.has(t.payee)) m.set(t.payee, t.cat ?? ''); return m; }, [txns]);
  const cats = Object.values(book.categories).filter(c => c.kind === (type === 'INCOME' ? 'INCOME' : 'EXPENSE') && (!c.hidden || c.id === cat)).sort((a, b) => a.name.localeCompare(b.name));
  const loan = type === 'EMI' && to ? book.accounts[to] : undefined;
  const auto = loan && amount ? splitEmi(-balance(loan, txns.filter(t => t.id !== old?.id), date), loan.rate ?? 0, amount) : undefined;

  function pickType(t: TxnType) { setType(t); setCat(undefined); setErr(''); if (t !== type) { setTo(undefined); if (t === 'INCOME') setFrom(undefined); } }
  function payeeDone(v: string) {
    const c = known.get(clean(v));
    if (!cat && c && book.categories[c]?.kind === (type === 'INCOME' ? 'INCOME' : 'EXPENSE')) setCat(c);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (type === 'ADJUST') {
      if (!amount) return setErr('ENTER AN AMOUNT. USE A MINUS SIGN TO REDUCE THE BALANCE.');
    } else if (!amount || amount <= 0) return setErr('ENTER AN AMOUNT MORE THAN ZERO. YOU CAN ADD LIKE 120+45.');
    if (type === 'TRANSFER' && from === to) return setErr('CHOOSE TWO DIFFERENT ACCOUNTS.');
    const principal = type === 'EMI' ? (prin ? toPaise(prin) : auto?.principal) : undefined;
    if (type === 'EMI' && (principal === null || principal === undefined || principal < 0 || principal > amount)) return setErr('THE LOAN PART MUST BE BETWEEN ZERO AND THE EMI AMOUNT.');
    const emiCat = Object.values(book.categories).find(c => c.name === 'LOAN EMI')?.id;
    const t: Txn = {
      id: old?.id ?? newId(), type, date, amount, who, by: old?.by ?? user!.uid, at: old?.at ?? Date.now(),
      period: type === 'INCOME' || (draft.rec && type !== 'EXPENSE') ? period : ymOf(date),
      from: type === 'INCOME' || type === 'ADJUST' ? undefined : from, to: type === 'EXPENSE' ? undefined : to,
      cat: type === 'EMI' ? emiCat : type === 'EXPENSE' || type === 'INCOME' ? cat : undefined,
      payee: clean(payee) || undefined, note: clean(note) || undefined, principal: principal ?? undefined, rec: draft.rec, recMonth: draft.recMonth,
    };
    if (t.type !== 'INCOME') t.period = ymOf(date);
    if (t.from) localStorage.setItem('lastFrom', t.from);
    saveTxn(t, old); say(old ? 'ENTRY UPDATED' : `SAVED ${inr(amount)}`); onClose();
  }
  return (
    <Modal title={old ? 'EDIT ENTRY' : 'NEW ENTRY'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        {type !== 'ADJUST' && <Seg label="TYPE" value={type} options={TYPES} onChange={pickType} />}
        <Field label="AMOUNT" wide><div className="bigamt"><b>₹</b><input autoFocus inputMode={type === 'ADJUST' ? 'text' : 'decimal'} value={amt} onChange={e => setAmt(e.target.value)} placeholder="0" required aria-label="AMOUNT" /></div></Field>
        {type === 'EXPENSE' && <>
          <Field label="PAID FROM"><AccountSelect book={book} value={from} onChange={setFrom} kinds={['BANK', 'CASH', 'CARD', 'INVEST']} /></Field>
          <Field label="PAID TO"><input list="payees" value={payee} onChange={e => setPayee(e.target.value)} onBlur={e => payeeDone(e.target.value)} placeholder="SHOP OR PERSON" maxLength={60} /></Field>
        </>}
        {type === 'INCOME' && <>
          <Field label="RECEIVED IN"><AccountSelect book={book} value={to} onChange={setTo} /></Field>
          <Field label="RECEIVED FROM"><input list="payees" value={payee} onChange={e => setPayee(e.target.value)} onBlur={e => payeeDone(e.target.value)} maxLength={60} /></Field>
        </>}
        {type === 'TRANSFER' && <>
          <Field label="FROM"><AccountSelect book={book} value={from} onChange={setFrom} kinds={['BANK', 'CASH', 'INVEST', 'CARD']} /></Field>
          <Field label="TO" hint={to && { CARD: 'CREDIT CARD BILL PAYMENT', INVEST: 'MONEY INVESTED', LOAN: 'EXTRA LOAN REPAYMENT', BANK: '', CASH: '' }[book.accounts[to].kind]}><AccountSelect book={book} value={to} onChange={setTo} /></Field>
          <p className="wide help">USE THIS FOR CARD BILLS, INVESTING, CASH WITHDRAWALS AND SENDING MONEY TO EACH OTHER. IT IS NOT COUNTED AS SPENDING.</p>
        </>}
        {type === 'EMI' && <>
          <Field label="PAID FROM"><AccountSelect book={book} value={from} onChange={setFrom} kinds={['BANK', 'CASH', 'CARD']} /></Field>
          <Field label="LOAN"><AccountSelect book={book} value={to} onChange={setTo} kinds={['LOAN']} empty="CHOOSE LOAN" /></Field>
          <Field label="PART THAT REDUCES THE LOAN" wide hint={auto && `INTEREST THIS MONTH IS ABOUT ${inr(auto.interest)}. LEAVE BLANK TO USE ${inr(auto.principal)}.`}><input inputMode="decimal" value={prin} onChange={e => setPrin(e.target.value)} placeholder={auto ? toInput(auto.principal) : 'WORKED OUT FOR YOU'} /></Field>
          {!Object.values(book.accounts).some(a => a.kind === 'LOAN') && <p className="wide help">ADD THE LOAN UNDER ACCOUNTS FIRST, OR RECORD THE EMI AS SPENT WITH THE CATEGORY LOAN EMI.</p>}
        </>}
        {(type === 'EXPENSE' || type === 'INCOME') && <Field label="CATEGORY"><select required value={cat ?? ''} onChange={e => setCat(e.target.value)}><option value="">CHOOSE CATEGORY</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        <Field label="DATE"><input type="date" required value={date} onChange={e => { const v = e.target.value; if (!v) return; if (period === ymOf(date)) setPeriod(ymOf(v)); setDate(v); }} /></Field>
        {type === 'INCOME' && <Field label="COUNTS AS INCOME FOR" hint="SALARY PAID ON THE 10TH CAN COUNT FOR THE MONTH BEFORE"><select value={period} onChange={e => setPeriod(e.target.value)}>{[...new Set([-1, 0, 1].map(n => addMonths(ymOf(date), n)).concat(period))].sort().map(m => <option key={m} value={m}>{showMonth(m)}</option>)}</select></Field>}
        {type !== 'ADJUST' && <div className="field wide"><span>{type === 'EXPENSE' ? 'SPENT FOR' : type === 'INCOME' ? 'WHOSE INCOME' : 'WHOSE'}</span><WhoSeg value={who} set={setWho} /></div>}
        <Field label="NOTE" wide><input value={note} onChange={e => setNote(e.target.value)} maxLength={140} /></Field>
        <datalist id="payees">{[...known.keys()].slice(0, 300).map(p => <option key={p} value={p} />)}</datalist>
        {err && <p className="err wide" role="alert">{err}</p>}
        <div className="actions wide">
          {old && <button type="button" className="btn danger" onClick={() => { removeTxn(old); onClose(); }}>DELETE</button>}
          <button className="btn primary">{old ? 'SAVE CHANGES' : 'SAVE ENTRY'}</button>
        </div>
        {old && <p className="wide help">ADDED BY {old.by === book.people.p2.uid ? book.people.p2.name : book.people.p1.name}{old.by === user!.uid && me ? ' (YOU)' : ''}</p>}
      </form>
    </Modal>
  );
}

const KINDS: [Account['kind'], string][] = [['BANK', 'BANK'], ['CASH', 'CASH'], ['CARD', 'CARD'], ['INVEST', 'INVEST'], ['LOAN', 'LOAN']];
export function AccountForm({ acc, onClose }: { acc?: Account; onClose: () => void }) {
  const { book, txns, put, say, me } = useBook();
  const [a, setA] = useState<Partial<Account>>(acc ?? { kind: 'BANK', owner: me, openingDate: today() });
  const debt = a.kind === 'CARD' || a.kind === 'LOAN';
  const [open, setOpen] = useState(acc ? toInput(debt ? -acc.opening : acc.opening) : '');
  const [cost, setCost] = useState(toInput(acc?.cost)); const [limit, setLimit] = useState(toInput(acc?.limit));
  const [err, setErr] = useState('');
  const set = (p: Partial<Account>) => setA({ ...a, ...p });
  const used = !!acc && (txns.some(t => t.from === acc.id || t.to === acc.id) || Object.values(book.recurring).some(r => r.from === acc.id || r.to === acc.id) || Object.values(book.goals).some(g => g.account === acc.id));
  function submit(e: FormEvent) {
    e.preventDefault();
    const o = toPaise(open || '0'), c = cost ? toPaise(cost) : undefined, l = limit ? toPaise(limit) : undefined;
    if (o === null || c === null || l === null) return setErr('ENTER AMOUNTS AS NUMBERS, LIKE 12500 OR 12500.50.');
    const name = clean(a.name ?? '');
    if (Object.values(book.accounts).some(x => x.id !== acc?.id && x.name === name)) return setErr('ANOTHER ACCOUNT ALREADY HAS THIS NAME.');
    const id = acc?.id ?? newId(), k = a.kind!;
    const v: Account = { id, name, kind: k, owner: a.owner!, opening: debt ? -o : o, openingDate: a.openingDate!, order: acc?.order ?? Object.keys(book.accounts).length, closed: a.closed || undefined };
    if (k === 'INVEST') v.cost = c ?? o;
    if (k === 'CARD') Object.assign(v, { limit: l, stmtDay: a.stmtDay ?? 1, dueDay: a.dueDay ?? 20 });
    if (k === 'LOAN') v.rate = a.rate ?? 0;
    put(['accounts', id], v); say('ACCOUNT SAVED'); onClose();
  }
  return (
    <Modal title={acc ? 'EDIT ACCOUNT' : 'NEW ACCOUNT'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {!acc && <Seg label="KIND" value={a.kind!} options={KINDS} onChange={kind => set({ kind })} />}
        <Field label="NAME" wide><input required maxLength={40} value={a.name ?? ''} onChange={e => set({ name: e.target.value })} placeholder={{ BANK: 'HDFC SAVINGS', CASH: 'CASH AT HOME', CARD: 'HDFC CREDIT CARD', INVEST: 'KOTAK NEO', LOAN: 'HOME LOAN' }[a.kind!]} /></Field>
        <div className="field wide"><span>WHOSE</span><WhoSeg value={a.owner!} set={owner => set({ owner })} /></div>
        <Field label={debt ? 'AMOUNT OWED ON THAT DATE' : a.kind === 'INVEST' ? 'VALUE ON THAT DATE' : 'OPENING BALANCE'}><input inputMode="decimal" value={open} onChange={e => setOpen(e.target.value)} placeholder="0" /></Field>
        <Field label="OPENING DATE" hint="BALANCE AT THE START OF THIS DAY"><input type="date" required value={a.openingDate} onChange={e => set({ openingDate: e.target.value })} /></Field>
        {a.kind === 'INVEST' && <Field label="MONEY PUT IN SO FAR" hint="USED TO SHOW YOUR GAIN OR LOSS" wide><input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} /></Field>}
        {a.kind === 'CARD' && <>
          <Field label="CREDIT LIMIT" wide><input inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} /></Field>
          <Field label="STATEMENT DAY"><input type="number" min={1} max={31} required value={a.stmtDay ?? ''} onChange={e => set({ stmtDay: +e.target.value || undefined })} /></Field>
          <Field label="PAYMENT DUE DAY"><input type="number" min={1} max={31} required value={a.dueDay ?? ''} onChange={e => set({ dueDay: +e.target.value || undefined })} /></Field>
        </>}
        {a.kind === 'LOAN' && <Field label="INTEREST % PER YEAR" wide><input type="number" min={0} max={60} step="0.01" required value={a.rate ?? ''} onChange={e => set({ rate: e.target.value === '' ? undefined : +e.target.value })} /></Field>}
        {acc && <label className="check wide"><input type="checkbox" checked={!!a.closed} onChange={e => set({ closed: e.target.checked })} />CLOSED: KEEP THE HISTORY, HIDE IT FROM NEW ENTRIES</label>}
        {err && <p className="err wide" role="alert">{err}</p>}
        <div className="actions wide">
          {acc && !used && <button type="button" className="btn danger" onClick={() => { put(['accounts', acc.id], undefined); say('ACCOUNT DELETED', () => put(['accounts', acc.id], acc)); onClose(); }}>DELETE</button>}
          <button className="btn primary">SAVE ACCOUNT</button>
        </div>
      </form>
    </Modal>
  );
}

/** Match the book to what the bank or broker app shows. */
export function ActualForm({ acc, onClose }: { acc: Account; onClose: () => void }) {
  const { book, txns, user, saveTxn, say } = useBook();
  const debt = acc.kind === 'CARD' || acc.kind === 'LOAN', now = balance(acc, txns, today());
  const [v, setV] = useState(''); const p = toPaise(v), diff = p === null ? null : (debt ? -p : p) - now;
  return (
    <Modal title={acc.kind === 'INVEST' ? 'UPDATE VALUE' : 'SET ACTUAL BALANCE'} onClose={onClose}>
      <form className="form" onSubmit={e => {
        e.preventDefault(); if (diff === null) return;
        if (diff) saveTxn({ id: newId(), type: 'ADJUST', date: today(), period: ymOf(today()), amount: diff, to: acc.id, who: acc.owner, by: user!.uid, at: Date.now(), note: acc.kind === 'INVEST' ? 'VALUE UPDATED' : 'BALANCE CORRECTED' });
        say(diff ? 'BALANCE UPDATED' : 'ALREADY CORRECT'); onClose();
      }}>
        <p className="wide help">{acc.name} · {whoName(book, acc.owner)} SHOWS {inr(debt ? -now : now)} IN THIS BOOK.</p>
        <Field label={debt ? 'ACTUAL AMOUNT OWED TODAY' : 'ACTUAL FIGURE TODAY'} wide hint={diff ? `DIFFERENCE ${inr(diff)}` : undefined}><input autoFocus required inputMode="decimal" value={v} onChange={e => setV(e.target.value)} /></Field>
        <div className="actions wide"><button className="btn primary" disabled={diff === null}>UPDATE</button></div>
      </form>
    </Modal>
  );
}

export function RecurringForm({ rec, onClose }: { rec?: Recurring; onClose: () => void }) {
  const { book, put, say, me } = useBook();
  const [r, setR] = useState<Partial<Recurring>>(rec ?? { type: 'EXPENSE', day: 5, start: ymOf(today()), who: me });
  const [amt, setAmt] = useState(toInput(rec?.amount)); const [err, setErr] = useState('');
  const set = (p: Partial<Recurring>) => setR({ ...r, ...p });
  const inc = r.type === 'INCOME', withCat = r.type === 'EXPENSE' || inc;
  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = toPaise(amt);
    if (!amount || amount <= 0) return setErr('ENTER AN AMOUNT MORE THAN ZERO.');
    if (r.type === 'TRANSFER' && r.from === r.to) return setErr('CHOOSE TWO DIFFERENT ACCOUNTS.');
    if (r.end && r.end < r.start!) return setErr('THE LAST MONTH IS BEFORE THE FIRST MONTH.');
    const id = rec?.id ?? newId();
    put(['recurring', id], { id, name: clean(r.name!), type: r.type, amount, day: r.day, start: r.start, end: r.end || undefined, who: r.who, skips: r.skips,
      from: inc ? undefined : r.from, to: r.type === 'EXPENSE' ? undefined : r.to, cat: withCat ? r.cat : undefined, prevMonth: (inc && r.prevMonth) || undefined });
    say('SAVED'); onClose();
  }
  return (
    <Modal title={rec ? 'EDIT MONTHLY ITEM' : 'NEW MONTHLY ITEM'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Seg label="TYPE" value={r.type!} onChange={type => set({ type, cat: undefined, to: undefined })} options={[['EXPENSE', 'BILL'], ['EMI', 'LOAN EMI'], ['TRANSFER', 'SIP / MOVE'], ['INCOME', 'SALARY']]} />
        <Field label="NAME"><input required maxLength={60} value={r.name ?? ''} onChange={e => set({ name: e.target.value })} /></Field>
        <Field label="AMOUNT"><input required inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} /></Field>
        {!inc && <Field label="USUALLY PAID FROM" hint="YOU CAN CHANGE THIS EACH MONTH"><AccountSelect book={book} value={r.from} onChange={from => set({ from })} kinds={['BANK', 'CASH', 'CARD', 'INVEST']} /></Field>}
        {r.type !== 'EXPENSE' && <Field label={r.type === 'EMI' ? 'LOAN' : inc ? 'RECEIVED IN' : 'TO'}><AccountSelect book={book} value={r.to} onChange={to => set({ to })} kinds={r.type === 'EMI' ? ['LOAN'] : inc ? ['BANK', 'CASH'] : undefined} /></Field>}
        {withCat && <Field label="CATEGORY"><select required value={r.cat ?? ''} onChange={e => set({ cat: e.target.value })}><option value="">CHOOSE CATEGORY</option>{Object.values(book.categories).filter(c => c.kind === r.type && !c.hidden).sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        <Field label="DAY OF MONTH"><select value={r.day} onChange={e => set({ day: +e.target.value })}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}<option value={0}>LAST DAY</option></select></Field>
        <Field label="FIRST MONTH"><input type="month" required value={r.start} onChange={e => set({ start: e.target.value })} /></Field>
        <Field label="LAST MONTH" hint="LEAVE BLANK IF IT NEVER ENDS"><input type="month" value={r.end ?? ''} onChange={e => set({ end: e.target.value })} /></Field>
        {inc && <label className="check wide"><input type="checkbox" checked={!!r.prevMonth} onChange={e => set({ prevMonth: e.target.checked })} />COUNT IT FOR THE MONTH BEFORE (10 JAN SALARY IS FOR DECEMBER)</label>}
        <div className="field wide"><span>WHOSE</span><WhoSeg value={r.who!} set={who => set({ who })} /></div>
        {err && <p className="err wide" role="alert">{err}</p>}
        <div className="actions wide">
          {rec && <button type="button" className="btn danger" onClick={() => { put(['recurring', rec.id], undefined); say('REMOVED. PAST ENTRIES ARE KEPT', () => put(['recurring', rec.id], rec)); onClose(); }}>DELETE</button>}
          <button className="btn primary">SAVE</button>
        </div>
      </form>
    </Modal>
  );
}
export const monthDay = (r: Recurring) => (r.day === 0 ? 'LAST DAY' : `DAY ${dayIn('2026-01', r.day).slice(8)}`);
